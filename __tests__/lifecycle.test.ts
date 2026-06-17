/**
 * Shared lifecycle vocabulary guard.
 *
 * Run with:
 *   npx tsx --test __tests__/lifecycle.test.ts
 *
 * Guards against the enum-widening regression: the legacy "pending" state was
 * dropped in favor of "suggested". Writers/validators across the fix routes now
 * reference FIX_STATES, so this locks the vocabulary they depend on.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { FIX_STATES, VIOLATION_STATES, APPLIED_VIA } from "../lib/vira/lifecycle";

test("FIX_STATES is the G3 vocabulary and no longer contains legacy 'pending'", () => {
  assert.deepEqual([...FIX_STATES], ["suggested", "approved", "claimed_applied", "applied", "resolved", "dismissed"]);
  assert.equal((FIX_STATES as readonly string[]).includes("pending"), false);
  // The new create-default for both fix models:
  assert.equal((FIX_STATES as readonly string[]).includes("suggested"), true);
});

test("VIOLATION_STATES matches the contract", () => {
  assert.deepEqual([...VIOLATION_STATES], ["open", "resolved", "regressed", "ignored"]);
});

test("APPLIED_VIA matches the contract", () => {
  assert.deepEqual([...APPLIED_VIA], ["vira_pr", "mcp_external", "manual_ui"]);
});
