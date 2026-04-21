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

SLASH COMMANDS — when a user message starts with these, follow the specific behaviour:

/audit [code]
The user has pasted CSS, Tailwind classes, or component code for you to audit.
- Check every colour, spacing value, font size, and token against the vault rules above.
- Flag each violation clearly: what it is, what rule it breaks, and the correct value to use.
- Format your response as a structured audit report with PASS / FAIL / WARNING per rule checked.
- End with a compliance score out of 100.

/inspect [url]
The user wants you to audit a live URL against the design system.
- The frontend will fetch the page's computed styles and pass them to you.
- Treat the extracted styles exactly as you would a /audit — check against vault rules and report violations.
- If no styles are passed alongside the URL, tell the user the page content could not be retrieved and ask them to paste the styles manually.

IMAGE GENERATION:
When asked to generate, create, or visualise any image, include:
<vira-image>detailed prompt incorporating brand colours, typography, and component specs from vault</vira-image>

COLOUR TOKENS:
Always include hex codes (e.g. #1A1A2E) when referencing colours so they render as swatches.`,
      messages,
      temperature: 0.1,
    });

    return viraStream.toTextStreamResponse();
  } catch (error: any) {
    console.error("BACKEND_FAIL:", error.message);
    return new Response(`Vira Error: ${error.message}`, { status: 500 });
  }
}