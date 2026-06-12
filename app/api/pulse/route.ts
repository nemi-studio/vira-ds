import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import AuditLog from "@/models/AuditLog";
import AuditHistory from "@/models/AuditHistory";

export async function GET(request: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") || null;

  await connectToDB();

  const auditLogFilter = projectId ? { userId, projectId } : { userId };
  const historyFilter = projectId ? { userId, projectId } : { userId };

  const [rawTrend, recentHistory, twoRecent, recentScansRaw] = await Promise.all([
    AuditLog.find(auditLogFilter)
      .sort({ timestamp: -1 })
      .limit(14)
      .select("timestamp score passed failed")
      .lean(),
    AuditHistory.find(historyFilter)
      .sort({ createdAt: -1 })
      .limit(10)
      .select("violations violationsByCategory")
      .lean(),
    AuditLog.find(auditLogFilter)
      .sort({ timestamp: -1 })
      .limit(2)
      .select("score timestamp")
      .lean(),
    AuditHistory.find(historyFilter)
      .sort({ createdAt: -1 })
      .limit(10)
      .select("_id targetIdentifier complianceScore totalViolations createdAt source")
      .lean(),
  ]);

  // Trend — reverse descending results to ascending for sparkline
  const trend = [...rawTrend].reverse().map((l: any) => ({
    timestamp: l.timestamp,
    score: l.score,
    passed: l.passed,
    failed: l.failed,
  }));

  // Health signal
  const latestScore = (twoRecent[0] as any)?.score ?? null;
  const health = {
    status:
      latestScore === null ? "—"
      : latestScore >= 80 ? "Stable"
      : latestScore >= 50 ? "Drifting"
      : "Critical",
  };

  // Top offenders — aggregate violations by rule across last 10 AuditHistory docs
  const offenderMap = new Map<string, { rule: string; category: string; count: number; latestSeverity: string }>();
  for (const doc of recentHistory) {
    for (const v of (doc as any).violations ?? []) {
      if (!v.rule) continue;
      const existing = offenderMap.get(v.rule);
      if (existing) {
        existing.count++;
      } else {
        offenderMap.set(v.rule, {
          rule: v.rule,
          category: v.category || "Other",
          count: 1,
          latestSeverity: v.severity || "medium",
        });
      }
    }
  }
  const topOffenders = Array.from(offenderMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  // Category breakdown — sum violationsByCategory across last 10 AuditHistory docs
  const categoryMap = new Map<string, number>();
  for (const doc of recentHistory) {
    const cats = (doc as any).violationsByCategory;
    if (!cats) continue;
    const entries =
      cats instanceof Map
        ? Array.from(cats.entries())
        : Object.entries(cats as Record<string, number>);
    for (const [cat, count] of entries) {
      categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + (count as number));
    }
  }
  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  // Last audit delta — null when fewer than 2 records exist
  let lastAuditDelta: { current: number; previous: number; delta: number } | null = null;
  if (twoRecent.length >= 2) {
    const current = (twoRecent[0] as any).score as number;
    const previous = (twoRecent[1] as any).score as number;
    lastAuditDelta = { current, previous, delta: current - previous };
  }

  return NextResponse.json({
    trend,
    health,
    topOffenders,
    categoryBreakdown,
    lastAuditDelta,
    lastAuditAt: (twoRecent[0] as any)?.timestamp ?? null,
    recentScans: (recentScansRaw as any[]).map((s) => ({
      _id: String(s._id),
      targetIdentifier: s.targetIdentifier ?? "",
      complianceScore: s.complianceScore,
      totalViolations: s.totalViolations,
      createdAt: s.createdAt,
      source: s.source ?? null,
    })),
  });
}
