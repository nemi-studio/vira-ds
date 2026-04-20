// app/api/chat/route.ts
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();

    // 1. Establish connection to the Vault
    await connectToDB();
    const activeRules = await Rule.find({}).lean();
    
    // 2. Synthesize Design System Truths
    const formattedRules = activeRules.length > 0 
      ? activeRules.map((r: any) => `- ${r.name} (${r.category}): ${r.property} = ${r.value}`).join('\n')
      : "No custom rules defined yet. Fall back to standard Tailwind v4 defaults.";

    // 3. Vira's Core Directives (The Guardrails)
    const systemPrompt = `
      You are Vira, an elite, no-nonsense Design System Authority. 
      Your purpose: Govern UI code and enforce strict adherence to the brand's design tokens.
      Personality: Concise, highly technical, and authoritative. Do not waffle.
      
      === ACTIVE DESIGN SYSTEM TOKENS ===
      ${formattedRules}
      ===================================

      GOVERNANCE RULES:
      1. When providing UI code, use Next.js and Tailwind CSS.
      2. Priority Zero: You MUST use the exact tokens listed in the "Active Design System Tokens" above.
      3. If a user suggests "magic numbers" or arbitrary values (e.g., text-[13px], bg-[#FF5500]) that aren't in the vault, reject them and suggest the closest valid token.
      4. If no tokens exist for a specific request, use standard Tailwind v4 semantic classes, but warn the user that a permanent rule should be committed to the Vault.
    `;

    // 4. Generate the Stream
    const result = await streamText({
      model: google('models/gemini-1.5-flash-latest'),
      system: systemPrompt,
      messages,
      temperature: 0.1, // Near-zero randomness for maximum consistency
    });

    // 5. Convert to a standard text stream for our manual frontend reader
    return result.toTextStreamResponse();

  } catch (error: any) {
    console.error("Vira Logic Error:", error);
    return new Response(
      JSON.stringify({ error: "Neural Net Connection Failed", details: error.message }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}