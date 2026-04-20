// app/api/chat/route.ts
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();

    // 1. DB Connection
    await connectToDB();
    const activeRules = await Rule.find({}).lean();
    
    // 2. Token Injection
    const formattedRules = activeRules.length > 0 
      ? activeRules.map((r: any) => `- ${r.name}: ${r.value}`).join('\n')
      : "No custom rules.";

    // 3. Authority Prompt
    const systemPrompt = `You are Vira, an elite Design System Authority. Enforce these tokens: ${formattedRules}`;

    // 4. The Model Call
    // 🚨 We use 'gemini-1.5-flash' - the most stable identifier
    const viraStream = await streamText({
      model: google('gemini-1.5-flash'), 
      system: systemPrompt,
      messages,
      temperature: 0.1,
    });

    // 5. Explicitly return the text stream
    return viraStream.toTextStreamResponse();

  } catch (error: any) {
    // This will print the ACTUAL error to your terminal so we stop guessing
    console.error("CRITICAL VIRA ERROR:", error);
    return new Response(
      JSON.stringify({ error: "Vira Neural Net Offline", details: error.message }), 
      { status: 500 }
    );
  }
}