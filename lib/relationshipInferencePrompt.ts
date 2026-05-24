interface TokenInput {
  name: string;
  value: string;
  category: string;
  properties?: Array<{ key: string; value: string }>;
}

export interface SuggestedRelationship {
  sourceToken: string;
  targetToken: string;
  relationshipType: "works_well_with" | "doesnt_work_with" | "derived_from";
  confidence: "high" | "medium" | "low";
  rationale: string;
  accessibilityNote?: string;
  styleNote?: string;
}

export function buildRelationshipInferencePrompt(tokens: TokenInput[]): string {
  const tokenList = tokens
    .map((t) => {
      const props = t.properties?.length
        ? " | " + t.properties.map((p) => `${p.key}: ${p.value}`).join(", ")
        : "";
      return `- name:"${t.name}" category:${t.category} value:${t.value}${props}`;
    })
    .join("\n");

  return `You are a design system expert analysing design tokens for a product UI.

Below is a list of design tokens. Each token has a name, category, value, and optional CSS properties.

Your task: identify meaningful pairings between tokens that would be useful to a designer or developer. Focus on:
- Colour contrast pairings (foreground/background combinations that meet WCAG AA — 4.5:1 for normal text, 3:1 for large text)
- Alias chains (a semantic token that is derived from or references a primitive)
- Typographic scale relationships (caption derived from body, heading scale derived from a base)
- Colour that intentionally clashes or should not be used together (e.g. two primary colours side by side, or colours that create accessibility failures)

Tokens:
${tokenList}

Output a JSON array (no markdown, no prose — raw JSON only) of up to 30 suggestion objects. Each object must have exactly these fields:
{
  "sourceToken": "<token name string>",
  "targetToken": "<token name string>",
  "relationshipType": "works_well_with" | "doesnt_work_with" | "derived_from",
  "confidence": "high" | "medium" | "low",
  "rationale": "<one or two plain-English sentences explaining WHY this relationship matters for the design system. Write like a human design lead, not a spec document. No token names repeated back, no contrast ratios, no jargon — just the insight.>",
  "accessibilityNote": "<optional: one short, specific, scannable fact about accessibility. Must complete the sentence 'Accessibility: …'. Give the contrast ratio and WCAG pass/fail grade, or a concrete usage constraint. E.g. 'Contrast 4.6:1 — passes WCAG AA for normal text.' or 'Fails AA at small sizes — use for decorative elements only.'>",
  "styleNote": "<optional: one short, specific, scannable fact about how or where this pairing is used in practice. Must complete the sentence 'Usage: …'. E.g. 'Standard pairing for body text on surface backgrounds.' or 'Reserved for destructive actions — not for general UI.'>"
}

Rules:
- sourceToken and targetToken must be exact name strings from the token list above (e.g. "m3-ref-primary-primary40")
- Do not repeat the same pair in both directions
- Only include pairings you have genuine evidence for from the token data
- Prefer "high" confidence only when the relationship is unambiguous (e.g. clear alias chain, clear WCAG pass/fail)
- rationale, accessibilityNote, and styleNote must be distinct in tone: rationale is a human insight, the other two are concise reference facts
- If fewer than 3 meaningful pairings exist, output an empty array []
- Output ONLY the JSON array, nothing else`;
}
