/**
 * Extended audit result types for the three-layer brand judgement system.
 *
 * Layer A = token rules (design tokens, colours, typography, spacing, etc.)
 * Layer B = compositional rules (hierarchy, spacing, density, element usage, typography pairings)
 * Layer C = gestalt/personality (brand dimensions, visual language, channel tones)
 */

// ── Shared ────────────────────────────────────────────────────────────────────

export type RuleSeverity = "error" | "warning" | "observation";
export type RuleLayer = "A" | "B" | "C";

// ── Extracted visual properties ───────────────────────────────────────────────

export interface ExtractedProperties {
  colors?: string[];
  fontSizes?: number[];
  fontFamilies?: string[];
  fontWeights?: string[];
  estimatedNegativeSpaceRatio?: number;
  dominantElements?: string[];
}

// ── Layer A — token violations ────────────────────────────────────────────────

export interface TokenViolation {
  rule: string;
  status: "pass" | "fail" | "within-latitude";
  detail: string;
  suggestion?: string;
  category?: string;
  foundValue?: string;
  tokenVar?: string;
  deviation?: number;
}

// ── Layer B — compositional violations ───────────────────────────────────────

export interface CompositionalViolation {
  ruleName: string;
  type:
    | "hierarchy"
    | "spacing"
    | "density"
    | "element_usage"
    | "typography_pairing";
  description: string;
  severity: "error" | "warning";
  found?: string;
  expected?: string;
}

// ── Layer C — gestalt observations ───────────────────────────────────────────

export interface GestaltObservation {
  dimension?: string;
  observedPosition?: number;
  brandPosition?: number;
  description: string;
  severity: "observation";
}

// ── Score breakdown ───────────────────────────────────────────────────────────

export interface ScoreBreakdown {
  token: number;         // Layer A score (0–100)
  compositional: number; // Layer B score (0–100)
  gestalt: number;       // Layer C score (0–100)
}

// ── Full extended result ──────────────────────────────────────────────────────

export interface ExtendedAuditResult {
  // Layer A
  violations: TokenViolation[];
  complianceScore: number;
  passedRules: string[];

  // Layer B
  compositionalViolations?: CompositionalViolation[];

  // Layer C
  gestaltObservations?: GestaltObservation[];

  // Score breakdown across all three layers
  scoreBreakdown?: ScoreBreakdown;

  // Plain-English summary
  summary?: string;

  // Visual properties extracted from the image
  extractedProperties?: ExtractedProperties;

  // True if the weighted compliance score is ≥ 70
  withinLatitude?: boolean;

  // Set when content moderation blocks the image
  blocked?: boolean;
  // Generic user-facing message — never expose the internal moderation reason
  blockReason?: string;

  // Set when moderation allows the image but flags it for review
  flagged?: boolean;
}
