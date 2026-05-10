import Anthropic from "@anthropic-ai/sdk";
import type { Violation, ClassifiedViolation, FixType } from "./types";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const BASE_SYSTEM_PROMPT = `You are Vira, a design system compliance assistant.

You receive a batch of design token violations found in a codebase. Each violation is a hardcoded value that should be replaced with a design token.

For each violation return:
- confidence: float 0.0–1.0 — how certain you are the suggested token is the right replacement
- fixType: "auto" if confidence > 0.85 (safe to apply automatically), "review" if 0.5–0.85 (likely correct but worth a human check), "escalate" if < 0.5 (ambiguous, needs design judgment), "intentional" if the deviation appears deliberate and within configured tolerance
- reasoning: one short sentence explaining your confidence level — write it for a developer colleague, not a linter

Rules:
- If foundValue exactly matches the token's expectedValue, confidence should be very high (≥ 0.9)
- If the token name clearly describes the context (e.g. color-danger matches a red value), boost confidence
- Lower confidence if the same hex appears in multiple semantic contexts
- "escalate" violations get reasoning that explains the ambiguity
- "intentional" violations get reasoning that notes the deviation looks deliberate

Respond with ONLY a valid JSON array, one object per violation, in the same order as the input. No markdown, no preamble.

Schema per object:
{
  "name": "string (echo back the token name)",
  "confidence": number,
  "fixType": "auto" | "review" | "escalate" | "intentional",
  "reasoning": "string"
}`;

function buildSystemPrompt(tolerances: Record<string, number> | null): string {
  if (!tolerances) return BASE_SYSTEM_PROMPT;

  const nonZero = Object.entries(tolerances).filter(([, v]) => v > 0);
  if (nonZero.length === 0) return BASE_SYSTEM_PROMPT;

  const toleranceNote = `
Note: The following category tolerances are configured for this project:
${JSON.stringify(tolerances, null, 2)}

A deviation within tolerance is intentional brand expression, not a violation. If the deviation percentage appears to be within the configured tolerance for the category, use fixType: "intentional" with confidence reflecting how deliberately the deviation appears. Do not suggest auto-fixing intentional deviations.`;

  return BASE_SYSTEM_PROMPT + toleranceNote;
}

export async function classifyViolations(
  violations: Violation[],
  tolerances: Record<string, number> | null = null
): Promise<ClassifiedViolation[]> {
  if (violations.length === 0) return [];

  const payload = violations.map((v) => ({
    name: v.name,
    foundValue: v.foundValue,
    expectedValue: v.expectedValue,
    file: v.file,
    line: v.line,
  }));

  const response = await client.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 4096,
    system: buildSystemPrompt(tolerances),
    messages: [
      {
        role: "user",
        content: `Classify these ${violations.length} violation(s):\n${JSON.stringify(payload, null, 2)}`,
      },
    ],
  });

  const raw = response.content[0].type === "text" ? response.content[0].text.trim() : "[]";

  let parsed: Array<{ name: string; confidence: number; fixType: FixType; reasoning: string }>;
  try {
    const clean = raw.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    parsed = JSON.parse(clean);
  } catch {
    throw new Error(`Classifier returned invalid JSON: ${raw.slice(0, 200)}`);
  }

  return violations.map((v, i) => {
    const result = parsed[i] ?? parsed.find((r) => r.name === v.name);
    if (!result) throw new Error(`Classifier missing result for violation "${v.name}"`);
    return {
      ...v,
      confidence: result.confidence,
      fixType: result.fixType,
      reasoning: result.reasoning,
    };
  });
}
