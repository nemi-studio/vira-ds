// app/api/chat/route.ts
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

export const maxDuration = 30;

export async function POST(req: Request) {
  console.log("-> Vira neural connection attempt...");

  try {
    // 1. Connection Guard: If this leg is missing, Vira cannot remember tokens.
    await connectToDB().catch(err => {
      console.error("CRITICAL: MongoDB Connection Leg is missing.", err.message);
      throw new Error("Pillar 1 Broken: Cannot connect to Vault.");
    });

    const { messages } = await req.json();

    // 2. Auth Guard: If this leg is missing, Vira cannot communicate with Gemini.
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      console.error("CRITICAL: GOOGLE_GENERATIVE_AI_API_KEY is missing in .env.local");
      throw new Error("Pillar 1 Broken: API Key Missing.");
    }

    const activeRules = await Rule.find({}).lean();
    
    // Format tokens for authority
    const formattedRules = activeRules.length > 0 
      ? activeRules.map((r: any) => `- ${r.name}: ${r.value}`).join('\n')
      : "No custom rules. Fallback to standard Tailwind v4 defaults.";

    const systemPrompt = `You are Vira, an elite Design System Authority. Use these tokens strictly: ${formattedRules}`;

    // 🚨 3. The Brain (Fixing the Scope Error): We explicitly await the stream initialization.
    console.log("-> Initializing Gemini brain...");
    
    // We change the model name to the most universal stable version
    const viraStream = await streamText({
      model: google('gemini-1.5-flash-latest'), 
      system: systemPrompt,
      messages,
      temperature: 0.1,
    });

    console.log("-> Vira is awake. Streaming pure text response...");
    
    // 4. Return as standard text so our simplified frontend can read it without errors.
    return viraStream.toTextStreamResponse();

  } catch (error: any) {
    console.error("Vira Logic Error:", error);
    
    // Send standard, readable text back to the frontend so it appears in the chat bubble.
    return new Response(`⚠️ Vira System Failure: ${error.message}`, { status: 500 });
  }
}