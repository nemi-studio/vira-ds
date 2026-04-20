import { streamText } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();

    await connectToDB();
    const activeRules = await Rule.find({}).lean();

    const formattedRules = activeRules.length > 0
      ? activeRules.map((r: any) => `- ${r.name}: ${r.value}`).join('\n')
      : "Standard Vira governance applies.";

    const viraStream = await streamText({
      model: anthropic('claude-sonnet-4-5'),
      system: `You are Vira, an elite Design Authority. Rules:\n${formattedRules}`,
      messages,
      temperature: 0.1,
    });

    return viraStream.toTextStreamResponse();

  } catch (error: any) {
    console.error("BACKEND_FAIL:", error.message);
    return new Response(`Vira Error: ${error.message}`, { status: 500 });
  }
}