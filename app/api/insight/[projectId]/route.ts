import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import Anthropic from "@anthropic-ai/sdk";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import ProjectInsight from "@/models/ProjectInsight";
import AuditLog from "@/models/AuditLog";
import AuditHistory from "@/models/AuditHistory";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { projectId } = await params;

  await connectToDB();

  // Verify project ownership
  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Return cached insight if generated within last 24 hours
  const fresh = await ProjectInsight.findOne({
    projectId,
    generatedAt: { $gte: new Date(Date.now() - 86_400_000) },
  });
  if (fresh) {
    return NextResponse.json({ insight: fresh.insight, context: fresh.context });
  }

  // Fetch data needed for generation
  const [recentLogs, recentHistory] = await Promise.all([
    AuditLog.find({ userId }).sort({ timestamp: -1 }).limit(2).lean(),
    AuditHistory.findOne({ projectId }).sort({ createdAt: -1 }).lean(),
  ]);

  // No audit data yet — nothing to say
  if (!recentHistory) return NextResponse.json({ insight: null });

  const score = (recentLogs[0] as any)?.score ?? null;
  const delta =
    recentLogs.length >= 2
      ? (recentLogs[0] as any).score - (recentLogs[1] as any).score
      : null;

  // Top category
  const cats = (recentHistory as any).violationsByCategory;
  let topCategory = "Unknown";
  if (cats) {
    const entries: [string, number][] =
      cats instanceof Map
        ? Array.from(cats.entries())
        : (Object.entries(cats) as [string, number][]);
    const sorted = entries.sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0) topCategory = sorted[0][0];
  }

  // Top violation rule
  const violations: any[] = (recentHistory as any).violations ?? [];
  const ruleCounts = new Map<string, number>();
  for (const v of violations) {
    if (v.rule) ruleCounts.set(v.rule, (ruleCounts.get(v.rule) ?? 0) + 1);
  }
  const topRule =
    ruleCounts.size > 0
      ? Array.from(ruleCounts.entries()).sort((a, b) => b[1] - a[1])[0][0]
      : "None";

  const prompt = `You are Vira. Given this brand compliance data, write exactly one sentence telling the design team the single most important thing to act on right now. Be specific. Name the token or category. No preamble.

Current score: ${score !== null ? `${score}%` : "unknown"}
Score change since last audit: ${delta !== null ? delta : "first audit"}
Biggest drift category: ${topCategory}
Most violated rule: ${topRule}

One sentence only. Start with the action, not the problem.`;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 150,
    messages: [{ role: "user", content: prompt }],
  });

  const insightText =
    response.content[0]?.type === "text" ? response.content[0].text.trim() : "";

  if (!insightText) return NextResponse.json({ insight: null });

  const context = { topOffender: topRule, topCategory, score, delta };

  await ProjectInsight.create({ projectId, userId, insight: insightText, context });

  return NextResponse.json({ insight: insightText, context });
}
