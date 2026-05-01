import { NextRequest, NextResponse } from "next/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import AuditHistory from "@/models/AuditHistory";
import SlackConnection from "@/models/SlackConnection";
import { fetchAndAuditUrl } from "@/app/actions/audit";
import { sendAuditNotification } from "@/lib/vira/slack";

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectToDB();

  const projects = await Project.find({
    monitoredUrl: { $exists: true, $ne: "" },
  }).lean();

  console.log(`[cron/audit] found ${projects.length} monitored projects`);

  const results: Array<{ projectId: string; projectName: string; url: string; score?: number; error?: string }> = [];
  let audited = 0;
  let errors = 0;

  for (const project of projects) {
    const projectId = (project._id as any).toString();
    const url = project.monitoredUrl as string;
    const userId = project.userId as string;

    try {
      console.log(`[cron/audit] auditing project=${projectId} url=${url}`);
      const summary = await fetchAndAuditUrl(url, projectId, userId);

      const violationsByCategory: Record<string, number> = {};
      for (const [cat, items] of Object.entries(summary.categories)) {
        violationsByCategory[cat] = items.filter(r => r.status === "fail").length;
      }

      await AuditHistory.create({
        userId,
        projectId,
        targetType: "url",
        targetIdentifier: url,
        complianceScore: summary.score,
        totalViolations: summary.failed,
        violationsByCategory,
        violations: summary.results
          .filter(r => r.status === "fail")
          .map(r => ({
            rule: r.rule,
            category: r.category,
            severity: "medium",
            message: r.detail,
            suggestion: r.suggestion,
          })),
        aiSummary: "",
        aiRecommendations: [],
      });

      // Notify via Slack if connected
      const slackConn = await SlackConnection.findOne({ userId });
      if (slackConn) {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://vira.design";
        try {
          await sendAuditNotification({
            webhookUrl: slackConn.webhookUrl,
            projectName: project.name as string,
            score: summary.score,
            totalChecks: summary.total,
            violations: summary.results
              .filter(r => r.status === "fail")
              .map(r => ({ rule: r.rule, message: r.detail, category: r.category })),
            consoleUrl: `${appUrl}/history`,
          });
          console.log(`[cron/audit] Slack notified for project=${projectId}`);
        } catch (slackErr: any) {
          console.error(`[cron/audit] Slack notify failed project=${projectId}:`, slackErr.message);
        }
      }

      results.push({ projectId, projectName: project.name as string, url, score: summary.score });
      audited++;
    } catch (err: any) {
      console.error(`[cron/audit] failed project=${projectId}:`, err.message);
      results.push({ projectId, projectName: project.name as string, url, error: err.message });
      errors++;
    }
  }

  console.log(`[cron/audit] done — audited: ${audited} errors: ${errors}`);
  return NextResponse.json({ audited, errors, results });
}
