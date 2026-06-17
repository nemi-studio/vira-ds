/**
 * Violation engine planning tests (DB-free isolation).
 *
 * Run with:
 *   npx tsx --test __tests__/violationEngine.test.ts
 *
 * Tests the pure planners (planScanReconciliation / planResolutions) with plain
 * objects — no MongoDB. The thin reconcileScanViolations wrapper that does I/O is
 * exercised separately at integration time.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planScanReconciliation,
  planResolutions,
  type ReconcileContext,
  type ExistingViolation,
  type ScanViolationInput,
} from "../lib/vira/violationReconcile";
import { computeViolationIdentity } from "../lib/vira/violationIdentity";

const NOW = new Date("2026-06-17T00:00:00.000Z");

function ctx(overrides: Partial<ReconcileContext> = {}): ReconcileContext {
  return {
    userId: "u1",
    projectId: "p1",
    surfaceId: "surf1",
    targetType: "url",
    urlId: "url1",
    scanId: "scanA",
    now: NOW,
    ...overrides,
  };
}

function identify(c: ReconcileContext, v: ScanViolationInput) {
  return {
    v,
    id: computeViolationIdentity({
      projectId: c.projectId,
      surfaceId: c.surfaceId,
      rule: v.rule,
      foundValue: v.foundValue,
      snippet: v.snippet,
      message: v.message,
    }),
  };
}

test("new violation → upsert insert, status open, occurrenceCount 1, firstSeen=lastSeen", () => {
  const c = ctx();
  const v: ScanViolationInput = { rule: "color-danger", foundValue: "#fff", category: "Colors" };
  const { ops, counts } = planScanReconciliation(c, [identify(c, v)], new Map());

  assert.equal(counts.created, 1);
  assert.equal(ops.length, 1);
  const op = ops[0].updateOne;
  assert.equal(op.upsert, true);
  const ins = op.update.$setOnInsert;
  assert.equal(ins.status, "open");
  assert.equal(ins.occurrenceCount, 1);
  assert.equal(ins.firstSeenScanId, "scanA");
  assert.equal(ins.lastSeenScanId, "scanA");
  assert.equal(ins.keyStrategy, "found_value");
  assert.equal(ins.urlId, "url1");
});

test("existing, NEW scan → $inc occurrenceCount + move lastSeen", () => {
  const c = ctx({ scanId: "scanB" });
  const v: ScanViolationInput = { rule: "color-danger", foundValue: "#fff" };
  const { id } = identify(c, v);
  const existing: ExistingViolation = { _id: "x1", violationKey: id.violationKey, status: "open", lastSeenScanId: "scanA" };

  const { ops, counts } = planScanReconciliation(c, [identify(c, v)], new Map([[id.violationKey, existing]]));
  assert.equal(counts.updated, 1);
  assert.equal(counts.refreshed, 0);
  const op = ops[0].updateOne;
  assert.deepEqual(op.filter, { _id: "x1" });
  assert.equal(op.update.$inc.occurrenceCount, 1);
  assert.equal(op.update.$set.lastSeenScanId, "scanB");
});

test("IDEMPOTENT: existing, SAME scan → descriptor refresh only, NO $inc", () => {
  const c = ctx({ scanId: "scanA" });
  const v: ScanViolationInput = { rule: "color-danger", foundValue: "#fff", confidence: 0.9, fixType: "auto" };
  const { id } = identify(c, v);
  const existing: ExistingViolation = { _id: "x1", violationKey: id.violationKey, status: "open", lastSeenScanId: "scanA" };

  const { ops, counts } = planScanReconciliation(c, [identify(c, v)], new Map([[id.violationKey, existing]]));
  assert.equal(counts.refreshed, 1);
  assert.equal(counts.updated, 0);
  const op = ops[0].updateOne;
  assert.equal(op.update.$inc, undefined, "must NOT increment on same-scan reprocess");
  assert.equal(op.update.$set.confidence, 0.9, "Pass-2 classification is applied");
  assert.equal(op.update.$set.fixType, "auto");
  assert.equal(op.update.$set.lastSeenScanId, undefined, "lastSeen unchanged on same scan");
});

test("Pass-1 (unclassified) does NOT write null confidence/fixType", () => {
  const c = ctx();
  const v: ScanViolationInput = { rule: "r", foundValue: "#fff", confidence: null, fixType: null };
  const { ops } = planScanReconciliation(c, [identify(c, v)], new Map());
  const ins = ops[0].updateOne.update.$setOnInsert;
  assert.equal("confidence" in ins, false);
  assert.equal("fixType" in ins, false);
});

test("resolved → regressed on reappearance (new scan)", () => {
  const c = ctx({ scanId: "scanB" });
  const v: ScanViolationInput = { rule: "r", foundValue: "#fff" };
  const { id } = identify(c, v);
  const existing: ExistingViolation = { _id: "x1", violationKey: id.violationKey, status: "resolved", lastSeenScanId: "scanA" };

  const { ops, counts } = planScanReconciliation(c, [identify(c, v)], new Map([[id.violationKey, existing]]));
  assert.equal(counts.reappeared, 1);
  assert.equal(ops[0].updateOne.update.$set.status, "regressed");
});

test("ignored is sticky — not resurrected on reappearance", () => {
  const c = ctx({ scanId: "scanB" });
  const v: ScanViolationInput = { rule: "r", foundValue: "#fff" };
  const { id } = identify(c, v);
  const existing: ExistingViolation = { _id: "x1", violationKey: id.violationKey, status: "ignored", lastSeenScanId: "scanA" };

  const { ops, counts } = planScanReconciliation(c, [identify(c, v)], new Map([[id.violationKey, existing]]));
  assert.equal(counts.reappeared, 0);
  assert.equal(ops[0].updateOne.update.$set.status, undefined, "ignored stays ignored");
  assert.equal(ops[0].updateOne.update.$inc.occurrenceCount, 1);
});

test("planResolutions: open docs absent from current scan are resolved; present are kept", () => {
  const open = [
    { _id: "a", violationKey: "k1" },
    { _id: "b", violationKey: "k2" },
    { _id: "c", violationKey: "k3" },
  ];
  const current = new Set(["k1", "k3"]);
  const resolved = planResolutions(open, current);
  assert.deepEqual(resolved, ["b"]);
});

test("planResolutions: empty current scan resolves everything still open", () => {
  const open = [{ _id: "a", violationKey: "k1" }];
  assert.deepEqual(planResolutions(open, new Set()), ["a"]);
});
