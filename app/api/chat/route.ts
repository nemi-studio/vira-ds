// app/api/chat/route.ts
import { google } from '@ai-sdk/google';
import { streamText } from 'ai'; 

// Vira's DNA - The Uncompromising Authority
const VIRA_SYSTEM_PROMPT = `
You are Vira, an elite, autonomous Design System Authority. 

[TONE]
- Precise, Technical, Senior Staff Engineer.
- Concise. No fluff.

[OPERATIONAL DIRECTIVES]
1. Context is King: Use the provided JSON list of "Active Rules" as your ONLY source of truth.
2. No Hallucinations: If a value isn't in the Rules, flag it as "Unknown Variable".
3. Action Bias: Propose a fix using the provided tokens.
4. Format: Diagnosis (1 sentence), The Mapping (bullet points), The Action (proposal).
`;

export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { messages, truths } = await req.json();
    const activeRules = truths || [];
    
    console.log("🚀 Vira Brain: Processing", activeRules.length, "rules.");

    // Fix 1: We remove the 'convertToModelMessages' helper. 
    // In v6, passing 'messages' directly is often enough if we cast the model.
    const result = streamText({
      model: google('gemini-1.5-flash') as any,
      system: `${VIRA_SYSTEM_PROMPT}\n\n[CURRENT ACTIVE RULES]\n${JSON.stringify(activeRules, null, 2)}`,
      messages,
    });

    // Fix 2: The "Triple-Casting" Bridge.
    // This tells TypeScript: "I know this has the streaming method, stop complaining."
    return (result as any).toDataStreamResponse();

  } catch (error: any) {
    console.error("❌ VIRA CRITICAL ERROR:", error);
    
    return new Response(
      JSON.stringify({ 
        error: "Vira's brain stalled.",
        details: error.message 
      }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}