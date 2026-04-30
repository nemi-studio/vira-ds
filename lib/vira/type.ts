// lib/vira/types.ts

export type TokenType = 'color' | 'spacing' | 'typography' | 'shadow' | 'motion' | 'border'

export type FixType = 'auto' | 'review' | 'escalate'

export type Violation = {
  // Layer 1 — file scanner
  id: string                  // crypto.randomUUID()
  file: string                // "src/components/Button.jsx"
  line: number                // 42
  rawValue: string            // "#FF0000"

  // Layer 2 — token extractor
  tokenType: TokenType
  category: string            // "background-color", "font-weight", "margin"

  // Layer 3 — rule matcher
  rule: {
    id: string                // "no-hardcoded-colors"
    description: string       // "Use design tokens instead of hardcoded values"
  }
  possibleTokens: string[]    // ["--color-danger", "--color-brand-primary"]

  // Layer 4 — context builder
  snippet: string             // raw lines ±3 around the violation
  componentName: string       // "Button"
  propContext: string         // "variant=danger" or "" if not determinable
}

export type ClassifiedViolation = Violation & {
  confidence: number          // 0.0 – 1.0
  fixType: FixType
  suggestedFix: string        // "--color-danger" or "" if escalate
  reasoning: string           // one sentence, user-facing
}