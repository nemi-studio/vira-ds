export type FixType = "auto" | "review" | "escalate" | "intentional";

export interface Violation {
  name: string;           // token name, e.g. "color-accent-50"
  foundValue: string;     // hardcoded value found in code, e.g. "#74C69D"
  expectedValue: string;  // token value / correct replacement, e.g. "var(--color-accent-50)"
  file: string;           // source file or context label
  line: number;           // line number (0 if unknown)
}

export interface ClassifiedViolation extends Violation {
  confidence: number;     // 0.0 – 1.0
  fixType: FixType;
  reasoning: string;      // one sentence, human-facing
}
