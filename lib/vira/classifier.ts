// lib/vira/classifier.ts

import Anthropic from '@anthropic-ai/sdk'
import type { Violation, ClassifiedViolation } from './types'

const client = new Anthropic()

const SYSTEM_PROMPT = `You are Vira, a brand intelligence assistant embedded in a design system governance platform.

You receive batches of design token violations found in a codebase. For each violation, you must:
1. Assess confidence that the suggested token replacement is correct (0.0–1.0)
2. Assign a fix type: "auto" (>0.85 confidence, clear mapping), "review" (0.5–0.85, ambiguous), or "escalate" (<0.5, requires design judgment)
3. Suggest the single best token replacement, or "" if escalating
4. Write one short, human-friendly reasoning sentence — explain your thinking, not the rule

Tone: you are a collaborator, not a linter. Write reasoning as if explaining to a colleague.

Respond ONLY with a valid JSON array. One object per violation, in the same order as input. No preamble, no markdown fences.

Schema per object:
{
  "id": "string (echo back the violation id)",
  "confidence": number,
  "fixType": "auto" | "review" | "escalate",
  "suggestedFix": "string",
  "reasoning": "string"
}`

export async function classifyViolations(
  violations: Violation[],
  tokenLibrary: Record<string, string>  // { "--color-danger": "#FF0000", ... }
): Promise<ClassifiedViolation[]> {

  const payload = violations.map(v => ({
    id: v.id,
    file: v.file,
    line: v.line,
    rawValue: v.rawValue,
    tokenType: v.tokenType,
    category: v.category,
    rule: v.rule.description,
    possibleTokens: v.possibleTokens,
    componentName: v.componentName,
    propContext: v.propContext,
    snippet: v.snippet,
  }))

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: `Token library (for reference):\n${JSON.stringify(tokenLibrary, null, 2)}\n\nViolations to classify:\n${JSON.stringify(payload, null, 2)}`
      }
    ]
  })

  const raw = response.content[0].type === 'text' ? response.content[0].text : ''
  const results = JSON.parse(raw) as Array<{
    id: string
    confidence: number
    fixType: 'auto' | 'review' | 'escalate'
    suggestedFix: string
    reasoning: string
  }>

  // Merge classifier output back onto violation objects
  return violations.map(v => {
    const result = results.find(r => r.id === v.id)
    if (!result) throw new Error(`Classifier missing result for violation ${v.id}`)
    return { ...v, ...result }
  })
}