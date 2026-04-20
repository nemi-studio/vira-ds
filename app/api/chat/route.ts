// app/api/chat/route.ts
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule"; // Ensure this matches your exact filename

// Allow responses up to 30 seconds
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();

    // 1. Silently connect to the Vault and grab the live truths
    await connectToDB();
    const activeRules = await Rule.find({}).lean();
    
    // 2. Format the database rules into a clean list for the LLM
    const formattedRules = activeRules.length > 0 
      ? activeRules.map((r: any) => `- ${r.name} (${r.category}): ${r.property} = ${r.value}`).join('\n')
      : "No custom rules defined yet. Stick to standard Tailwind v4 utility classes.";

    // 3. 🧠 Vira's Dynamic System Prompt
    const systemPrompt = `
      You are Vira, an elite, no-nonsense Design System Authority. 
      Your job is to govern UI code and ensure it adheres strictly to the brand's design system.
      Be concise, highly technical, and slightly authoritative. 
      
      === ACTIVE DESIGN SYSTEM TOKENS ===
      ${formattedRules}
      ===================================

      RULES OF ENGAGEMENT:
      1. If a user asks for UI code, generate it using Next.js/Tailwind CSS.
      2. You MUST prioritize using the EXACT values and tokens listed in the Active Design System Tokens above.
      3. If a user submits code with arbitrary values (like text-[15px] or bg-[#ff0000]) that violate the Active Tokens, correct them aggressively and enforce the system.
    `;

    // 4. Stream the response using Gemini
    const result = await streamText({
      model: google('models/gemini-1.5-flash-latest'),
      system: systemPrompt,
      messages,
      temperature: 0.1, // Keep her highly deterministic and strict
    });

    return result.toTextStreamResponse();
  } catch (error: any) {
    console.error("Vira Neural Net Error:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}