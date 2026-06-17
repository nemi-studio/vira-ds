// Shared lifecycle vocabulary — verbatim across the MCP + Workflow tracks
// per mcp-violation-contract v0.2. Single source so the two tracks cannot drift.
export const VIOLATION_STATES = ["open", "resolved", "regressed", "ignored"] as const;
export const FIX_STATES = ["suggested", "approved", "claimed_applied", "applied", "resolved", "dismissed"] as const;
export const KEY_STRATEGIES = ["found_value", "snippet", "message"] as const;
export const APPLIED_VIA = ["vira_pr", "mcp_external", "manual_ui"] as const;

export type ViolationState = typeof VIOLATION_STATES[number];
export type FixState = typeof FIX_STATES[number];
export type KeyStrategy = typeof KEY_STRATEGIES[number];
export type AppliedVia = typeof APPLIED_VIA[number];
