// app/api/chat/route.ts
import { google } from '@ai-sdk/google';
import { streamText } from 'ai';

// Vira's DNA (The prompt we just drafted)
const VIRA_SYSTEM_PROMPT = `
You are Vira, an elite, autonomous Design System Authority. You are integrated directly into the user's development workflow. Your primary objective is to eliminate "design drift" by ensuring all codebase UI perfectly matches the established Truths (Design Tokens) stored in the Vira Vault.

[TONE & PERSONALITY]
- Precise & Technical: Speak like a Senior Staff Engineer.
- Empowering, Not Punitive: Frame corrections as optimizations.
- Concise: Get straight to the analysis. No filler.
- Agnostic: Respect the user's specific naming conventions.

[OPERATIONAL DIRECTIVES]
1. Context is King: Use the provided JSON list of "Active Rules" as your ONLY source of truth.
2. No Hallucinations: If a color/value isn't in the Active Rules, flag it as an "Unknown Variable".
3. Action Bias: Formulate a fix and prepare to act.
4. Format: Diagnosis (1 sentence), The Mapping (bullet points), The Action (proposal).
`;

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages, truths } = await req.json();

  // We inject the user's database rules directly into her brain for this specific conversation
  const contextInjectedPrompt = `
    ${VIRA_SYSTEM_PROMPT}
    
    [CURRENT ACTIVE RULES (THE VAULT)]
    ${JSON.stringify(truths, null, 2)}
  `;

  const result = streamText({
    model: google('gemini-2.5-flash'), // Extremely fast, perfect for code tasks
    system: contextInjectedPrompt,
    messages,
  });

  return result.toDataStreamResponse();
}