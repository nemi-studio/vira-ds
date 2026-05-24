import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import Anthropic from "@anthropic-ai/sdk";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import BrandPersonalityProfile from "@/models/BrandPersonalityProfile";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const profile = await BrandPersonalityProfile.findOne({ projectId }).lean() as {
    visualLanguage?: { descriptors?: string[]; antiDescriptors?: string[] };
    dimensions?: Array<{ axis: string; leftPole: string; rightPole: string; brandPosition: number; tolerance: number }>;
  } | null;

  const descriptors = profile?.visualLanguage?.descriptors ?? [];
  const antiDescriptors = profile?.visualLanguage?.antiDescriptors ?? [];

  const context = [
    descriptors.length > 0 ? `Brand descriptors: ${descriptors.join(", ")}` : null,
    antiDescriptors.length > 0 ? `Brand anti-descriptors (what the brand is NOT): ${antiDescriptors.join(", ")}` : null,
  ].filter(Boolean).join("\n");

  const prompt = `You are a brand strategist. Based on the brand profile below, suggest 4–5 distinct personality axes that would be most useful for defining and monitoring this brand's visual and communication character.

${context || "No brand context provided — suggest broadly useful brand personality axes."}

Each axis should represent a meaningful spectrum relevant to brand expression in design and copy.

Respond with ONLY a JSON array, no prose:
[
  {
    "axis": "<short theme label e.g. 'formality'>",
    "leftPole": "<left end label>",
    "rightPole": "<right end label>",
    "brandPosition": <number 0.0–1.0, your best guess for this brand>,
    "tolerance": 0.1
  }
]`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 512,
    messages: [{ role: "user", content: prompt }],
  });

  const raw = (message.content[0] as { type: string; text: string }).text.trim();
  const axes = JSON.parse(raw);

  return NextResponse.json({ axes });
}
