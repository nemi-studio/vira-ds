/**
 * Engine dry-run safety-invariant test (DB-free, via injected ViolationStore).
 *
 * Run with:
 *   npx tsx --test __tests__/violationEngineDryRun.test.ts
 *
 * Codifies the contract documented on reconcileScanViolations:
 *   dryRun === true  ⇒  accurate would-be counts AND zero writes
 *   dryRun === false ⇒  writes (bulkWrite / resolveMany) are invoked
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcileScanViolations, type ViolationStore } from "../lib/vira/violationEngine";
import { computeViolationIdentity } from "../lib/vira/violationIdentity";

const PROJECT = "p1";
const URL_ID = "url1"; // surfaceId === urlId for URL scans

function keyFor(rule: string, foundValue: string) {
  return computeViolationIdentity({ projectId: PROJECT, surfaceId: URL_ID, rule, foundValue }).violationKey;
}

// Scan reports two violations: one already stored (→ update), one new (→ create).
const SCAN = [
  { rule: "r1", foundValue: "#fff" },
  { rule: "r2", foundValue: "#000" },
];
const K1 = keyFor("r1", "#fff");

// Existing store state: K1 already open from an earlier scan; plus a stale open
// violation whose key is absent from this scan (→ would-be resolved by the sweep).
function makeStore() {
  const calls = { bulkWrite: 0, resolveMany: 0, bulkOps: [] as any[], resolvedIds: [] as unknown[] };
  const existing = [{ _id: "e1", violationKey: K1, status: "open", lastSeenScanId: "oldScan" }];
  const open = [
    { _id: "e1", violationKey: K1 },
    { _id: "e9", violationKey: "stale-key-not-in-scan" },
  ];
  const store: ViolationStore = {
    async findByKeys(_projectId, keys) {
      return existing.filter((e) => keys.includes(e.violationKey));
    },
    async bulkWrite(ops) {
      calls.bulkWrite++;
      calls.bulkOps = ops;
    },
    async findOpen() {
      return open;
    },
    async resolveMany(ids) {
      calls.resolveMany++;
      calls.resolvedIds = ids;
    },
  };
  return { store, calls, existingSnapshot: JSON.stringify(existing), openSnapshot: JSON.stringify(open), existing, open };
}

const baseParams = {
  userId: "u1",
  projectId: PROJECT,
  urlId: URL_ID,
  targetType: "url" as const,
  targetIdentifier: "https://example.com",
  scanId: "scanNew",
  scanViolations: SCAN,
  runResolutionSweep: true,
  now: new Date("2026-06-17T00:00:00.000Z"),
};

test("dryRun: accurate would-be counts AND zero writes", async () => {
  const { store, calls, existingSnapshot, openSnapshot, existing, open } = makeStore();

  const counts = await reconcileScanViolations({ ...baseParams, dryRun: true }, store);

  // Would-be counts are real (planners ran against the existing state).
  assert.equal(counts.created, 1, "r2 is new → 1 create");
  assert.equal(counts.updated, 1, "r1 already stored from an older scan → 1 update");
  assert.equal(counts.resolved, 1, "stale open violation absent from scan → 1 would-be resolve");

  // SAFETY INVARIANT: no writes.
  assert.equal(calls.bulkWrite, 0, "dryRun must NOT call bulkWrite");
  assert.equal(calls.resolveMany, 0, "dryRun must NOT call resolveMany");

  // Store state is byte-for-byte unchanged.
  assert.equal(JSON.stringify(existing), existingSnapshot, "existing state mutated");
  assert.equal(JSON.stringify(open), openSnapshot, "open state mutated");
});

test("non-dryRun: writes are invoked", async () => {
  const { store, calls } = makeStore();

  const counts = await reconcileScanViolations({ ...baseParams, dryRun: false }, store);

  assert.equal(counts.created, 1);
  assert.equal(counts.updated, 1);
  assert.equal(counts.resolved, 1);
  assert.equal(calls.bulkWrite, 1, "real run calls bulkWrite once");
  assert.equal(calls.resolveMany, 1, "real run calls resolveMany once");
  assert.deepEqual(calls.resolvedIds, ["e9"], "only the stale violation is resolved");
});

test("default (no dryRun flag) behaves as a real run", async () => {
  const { store, calls } = makeStore();
  await reconcileScanViolations({ ...baseParams }, store);
  assert.equal(calls.bulkWrite, 1);
  assert.equal(calls.resolveMany, 1);
});
