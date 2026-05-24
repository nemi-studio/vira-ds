import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import Anthropic from "@anthropic-ai/sdk";
import { validateProjectAccess } from "@/lib/validateProject";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const { dim } = await req.json();
  if (!dim) return NextResponse.json({ error: "Missing dim" }, { status: 400 });

  const prompt = `You are a brand strategist. Given this personality axis:
- Current left pole: "${dim.leftPole}"
- Current right pole: "${dim.rightPole}"
- Axis theme: "${dim.axis}"

Suggest improved, evocative single-word or short-phrase labels for each pole that clearly convey the contrast. The labels should feel human and useful to a designer choosing between them.

Respond with ONLY a JSON object, no prose:
{"leftPole": "...", "rightPole": "..."}`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 128,
    messages: [{ role: "user", content: prompt }],
  });

  const raw = (message.content[0] as { type: string; text: string }).text.trim();
  const parsed = JSON.parse(raw);

  return NextResponse.json({ leftPole: parsed.leftPole, rightPole: parsed.rightPole });
}
