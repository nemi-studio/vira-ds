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

Output a JSON array (no markdown, no prose — raw JSON only) of up to 100 suggestion objects. Each object must have exactly these fields:
{
  "sourceToken": "<token name string>",
  "targetToken": "<token name string>",
  "relationshipType": "works_well_with" | "doesnt_work_with" | "derived_from",
  "confidence": "high" | "medium" | "low",
  "rationale": "<one sentence explaining why>",
  "accessibilityNote": "<optional: WCAG contrast ratio or relevant accessibility detail>",
  "styleNote": "<optional: visual style observation>"
}

Rules:
- sourceToken and targetToken must be exact name strings from the token list above (e.g. "m3-ref-primary-primary40")
- Do not repeat the same pair in both directions
- Only include pairings you have genuine evidence for from the token data
- Prefer "high" confidence only when the relationship is unambiguous (e.g. clear alias chain, clear WCAG pass/fail)
- If fewer than 3 meaningful pairings exist, output an empty array []
- Output ONLY the JSON array, nothing else`;
}
