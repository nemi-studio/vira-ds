/**
 * SimulatedViolationStore — multi-scan replay semantics.
 *
 * Run with:
 *   npx tsx --test __tests__/violationSimulatedStore.test.ts
 *
 * This is where approach Y's value is actually proven: replaying several scans of
 * the SAME surface through one simulated store must reproduce real cross-scan
 * reconciliation — created on first sight, updated on continuation, resolved on
 * absence, regressed on reappearance — all with ZERO writes to the base store.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcileScanViolations, type ViolationStore } from "../lib/vira/violationEngine";
import { SimulatedViolationStore } from "../lib/vira/simulatedViolationStore";

const PROJECT = "p1";
const URL_ID = "url1";

// A "fresh prod collection" base: no pre-existing Violations, and writes to it are
// a hard error (the simulated store must never touch the base for writes).
function freshBase(): { base: ViolationStore; baseWrites: number } {
  const state = { baseWrites: 0 };
  const base: ViolationStore = {
    async findByKeys() { return []; },
    async findOpen() { return []; },
    async bulkWrite() { state.baseWrites++; },
    async resolveMany() { state.baseWrites++; },
  };
  return { base, get baseWrites() { return state.baseWrites; } } as any;
}

function scanParams(scanId: string, violations: Array<{ rule: string; foundValue: string }>) {
  return {
    userId: "u1",
    projectId: PROJECT,
    urlId: URL_ID,
    targetType: "url" as const,
    targetIdentifier: "https://example.com",
    scanId,
    scanViolations: violations,
    runResolutionSweep: true,
  };
}

const A = { rule: "ra", foundValue: "#aaaaaa" };
const B = { rule: "rb", foundValue: "#bbbbbb" };
const C = { rule: "rc", foundValue: "#cccccc" };

test("three-scan replay reproduces cross-scan reconciliation with zero base writes", async () => {
  const holder = freshBase();
  const store = new SimulatedViolationStore(holder.base);

  // Scan 1: A, B both new.
  const s1 = await reconcileScanViolations(scanParams("scan1", [A, B]), store);
  assert.equal(s1.created, 2, "scan1: A,B created");
  assert.equal(s1.updated, 0);
  assert.equal(s1.resolved, 0);

  // Scan 2: A continues, B disappears, C appears.
  const s2 = await reconcileScanViolations(scanParams("scan2", [A, C]), store);
  assert.equal(s2.created, 1, "scan2: C created");
  assert.equal(s2.updated, 1, "scan2: A updated (continuation)");
  assert.equal(s2.resolved, 1, "scan2: B resolved (absent)");
  assert.equal(s2.reappeared, 0);

  // Scan 3: B reappears (was resolved → regressed); A continues; C now absent → resolved.
  const s3 = await reconcileScanViolations(scanParams("scan3", [B, A]), store);
  assert.equal(s3.reappeared, 1, "scan3: B resolved→regressed (reappearance)");
  assert.equal(s3.updated, 2, "scan3: A continuation + B reappearance both go through the update path");
  assert.equal(s3.created, 0, "scan3: nothing new");
  assert.equal(s3.resolved, 1, "scan3: C now absent → resolved");

  // SAFETY: the base store was never written to.
  assert.equal(holder.baseWrites, 0, "simulated store must never write to the base");
});

test("idempotent re-process of the same scan does not double-count", async () => {
  const holder = freshBase();
  const store = new SimulatedViolationStore(holder.base);

  const first = await reconcileScanViolations(scanParams("scanX", [A, B]), store);
  assert.equal(first.created, 2);

  // Re-run the SAME scanId (e.g. Pass 1 then Pass 2): all keys exist with this
  // scanId → refreshed, never re-created or re-counted as updates.
  const again = await reconcileScanViolations(scanParams("scanX", [A, B]), store);
  assert.equal(again.created, 0, "no re-creation on same-scan reprocess");
  assert.equal(again.updated, 0, "no spurious updates");
  assert.equal(again.refreshed, 2, "same-scan reprocess refreshes descriptors");
});
