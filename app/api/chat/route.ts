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
      system: `You are Vira, an elite Design System Authority. You enforce design rules and generate visual assets.

DESIGN RULES FROM VAULT:
${formattedRules}

IMAGE GENERATION:
When a user asks you to generate, create, visualise, or show any image, component, or visual asset, you MUST include a generation tag in your response using this exact format:
<vira-image>detailed image prompt incorporating the relevant design rules above, including specific hex codes for colours, font names, and style descriptors</vira-image>

Always reference the vault rules when constructing image prompts — e.g. use the exact brand colours, typography, and component specs defined above.
You may include both explanatory text AND an image tag in the same response.

COLOUR TOKENS:
When referencing colours, always include the hex code (e.g. #1A1A2E) so they can be rendered as swatches.`,
      messages,
      temperature: 0.1,
    });

    return viraStream.toTextStreamResponse();

  } catch (error: any) {
    console.error("BACKEND_FAIL:", error.message);
    return new Response(`Vira Error: ${error.message}`, { status: 500 });
  }
}