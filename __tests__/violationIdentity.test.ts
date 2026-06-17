/**
 * Violation identity / normalization tests.
 *
 * Run with:
 *   npx tsx --test __tests__/violationIdentity.test.ts
 *
 * Covers the locked collision-collapse semantics, with MANDATORY coverage of the
 * lossless alpha boundary (rgba α=1 → hex vs rgba α<1 → canonical rgba).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeFoundValue,
  surfaceId,
  violationKey,
  computeViolationIdentity,
} from "../lib/vira/violationIdentity";

// ── normalizeFoundValue: hex equivalence ──────────────────────────────────────
test("3-digit and 6-digit hex collapse", () => {
  assert.equal(normalizeFoundValue("#fff"), "#ffffff");
  assert.equal(normalizeFoundValue("#FFF"), "#ffffff");
  assert.equal(normalizeFoundValue("#FfFfFf"), "#ffffff");
  assert.equal(normalizeFoundValue("#abc"), "#aabbcc");
});

test("rgb collapses to hex", () => {
  assert.equal(normalizeFoundValue("rgb(255,255,255)"), "#ffffff");
  assert.equal(normalizeFoundValue("rgb(255, 255, 255)"), "#ffffff");
  assert.equal(normalizeFoundValue("rgb(0,0,0)"), "#000000");
});

// ── MANDATORY: lossless alpha boundary ────────────────────────────────────────
test("rgba alpha == 1 collapses to hex (lossless)", () => {
  assert.equal(normalizeFoundValue("rgba(255,255,255,1)"), "#ffffff");
  assert.equal(normalizeFoundValue("rgba(255,255,255,1.0)"), "#ffffff");
  assert.equal(normalizeFoundValue("rgba(0,0,0,100%)"), "#000000");
  // hex with full alpha (8-digit) also collapses
  assert.equal(normalizeFoundValue("#ffffffff"), "#ffffff");
});

test("rgba alpha < 1 stays canonical rgba (NOT hex)", () => {
  assert.equal(normalizeFoundValue("rgba(0,0,0,0.5)"), "rgba(0, 0, 0, 0.5)");
  assert.equal(normalizeFoundValue("rgba(255,255,255,0.5)"), "rgba(255, 255, 255, 0.5)");
  assert.equal(normalizeFoundValue("rgba(0,0,0,50%)"), "rgba(0, 0, 0, 0.5)");
});

test("alpha boundary: α=1 and α<1 of the same color are DISTINCT keys", () => {
  const opaque = normalizeFoundValue("rgba(16,16,16,1)");
  const translucent = normalizeFoundValue("rgba(16,16,16,0.99)");
  assert.notEqual(opaque, translucent);
  assert.equal(opaque, "#101010");
  assert.equal(translucent, "rgba(16, 16, 16, 0.99)");
});

test("4-digit and 8-digit hex with partial alpha stay rgba", () => {
  // #0000007f → alpha ~0.498 → translucent
  const v = normalizeFoundValue("#0000007f");
  assert.ok(v.startsWith("rgba(0, 0, 0,"), `expected rgba, got ${v}`);
});

// ── hsl ───────────────────────────────────────────────────────────────────────
test("hsl lossless collapses to hex; matches named/hex equivalents", () => {
  assert.equal(normalizeFoundValue("hsl(0,100%,50%)"), "#ff0000");
  assert.equal(normalizeFoundValue("hsl(0, 100%, 50%)"), "#ff0000");
});

test("hsla alpha < 1 stays canonical rgba", () => {
  const v = normalizeFoundValue("hsla(0,100%,50%,0.5)");
  assert.equal(v, "rgba(255, 0, 0, 0.5)");
});

// ── named colors ──────────────────────────────────────────────────────────────
test("named colors collapse to hex, and unify with hex/short forms", () => {
  assert.equal(normalizeFoundValue("red"), "#ff0000");
  assert.equal(normalizeFoundValue("RED"), "#ff0000");
  assert.equal(normalizeFoundValue("red"), normalizeFoundValue("#f00"));
  assert.equal(normalizeFoundValue("white"), normalizeFoundValue("#ffffff"));
  assert.equal(normalizeFoundValue("rebeccapurple"), "#663399");
});

// ── zero-units ──────────────────────────────────────────────────────────────────
test("zero with units collapses to bare 0", () => {
  assert.equal(normalizeFoundValue("0px"), "0");
  assert.equal(normalizeFoundValue("0rem"), "0");
  assert.equal(normalizeFoundValue("0%"), "0");
  assert.equal(normalizeFoundValue("0"), "0");
});

test("non-zero units are NOT stripped", () => {
  assert.equal(normalizeFoundValue("16px"), "16px");
  assert.equal(normalizeFoundValue("1.5REM"), "1.5rem");
});

// ── whitespace / case / null ────────────────────────────────────────────────────
test("whitespace trimmed and case lowered", () => {
  assert.equal(normalizeFoundValue("  #FFFFFF  "), "#ffffff");
});

test("null / undefined / empty all normalize to empty string", () => {
  assert.equal(normalizeFoundValue(null), "");
  assert.equal(normalizeFoundValue(undefined), "");
  assert.equal(normalizeFoundValue(""), "");
  assert.equal(normalizeFoundValue("   "), "");
});

// ── surfaceId ───────────────────────────────────────────────────────────────────
test("surfaceId prefers urlId, else hashes target identifier deterministically", () => {
  assert.equal(surfaceId("urlid123", "ignored"), "urlid123");
  const a = surfaceId(undefined, "Code Sandbox");
  const b = surfaceId(undefined, "Code Sandbox");
  const c = surfaceId(undefined, "Other");
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{64}$/);
});

// ── violationKey: determinism + collapse ─────────────────────────────────────────
test("violationKey is deterministic and collapses equivalent found values", () => {
  const k1 = violationKey("proj", "surf", "color-danger", "#fff");
  const k2 = violationKey("proj", "surf", "color-danger", "#ffffff");
  const k3 = violationKey("proj", "surf", "color-danger", "rgb(255,255,255)");
  assert.equal(k1, k2);
  assert.equal(k2, k3);
  assert.match(k1, /^[0-9a-f]{64}$/);
});

test("violationKey differs by project, surface, rule, and value", () => {
  const base = violationKey("p", "s", "r", "#fff");
  assert.notEqual(base, violationKey("p2", "s", "r", "#fff"));
  assert.notEqual(base, violationKey("p", "s2", "r", "#fff"));
  assert.notEqual(base, violationKey("p", "s", "r2", "#fff"));
  assert.notEqual(base, violationKey("p", "s", "r", "#000"));
});

// ── computeViolationIdentity: strategy selection ─────────────────────────────────
test("identity uses found_value when present", () => {
  const id = computeViolationIdentity({ projectId: "p", surfaceId: "s", rule: "r", foundValue: "#fff", message: "msg" });
  assert.equal(id.keyStrategy, "found_value");
  // matches the documented found_value formula
  assert.equal(id.violationKey, violationKey("p", "s", "r", "#fff"));
});

test("identity falls back to snippet, then message", () => {
  const snip = computeViolationIdentity({ projectId: "p", surfaceId: "s", rule: "r", foundValue: null, snippet: "color: red", message: "m" });
  assert.equal(snip.keyStrategy, "snippet");

  const msg = computeViolationIdentity({ projectId: "p", surfaceId: "s", rule: "r", foundValue: "", snippet: "", message: "Hardcoded color" });
  assert.equal(msg.keyStrategy, "message");

  // strategies never collide for the same surface+rule
  assert.notEqual(snip.violationKey, msg.violationKey);
});

test("message strategy is deterministic and whitespace-insensitive", () => {
  const a = computeViolationIdentity({ projectId: "p", surfaceId: "s", rule: "r", message: "Hardcoded  COLOR found" });
  const b = computeViolationIdentity({ projectId: "p", surfaceId: "s", rule: "r", message: "hardcoded color found" });
  assert.equal(a.violationKey, b.violationKey);
});
