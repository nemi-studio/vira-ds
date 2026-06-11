import { NextRequest, NextResponse } from "next/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import UrlTarget from "@/models/UrlTarget";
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

  const projects = await Project.find({ scheduleEnabled: true }).lean();

  console.log(`[cron/audit] found ${projects.length} monitored projects`);

  const results: Array<{ projectId: string; projectName: string; url: string; score?: number; error?: string }> = [];
  let audited = 0;
  let errors = 0;

  for (const project of projects) {
    const projectId = (project._id as any).toString();
    const userId = project.userId as string;

    // Only scan ACTIVE UrlTargets (removedAt: null filters soft-deleted)
    const urlTargets = await UrlTarget.find({
      projectId: project._id,
      removedAt: null,
    }).lean();
    if (urlTargets.length === 0) continue;

    for (const urlTarget of urlTargets) {
      const url = urlTarget.url;
      try {
        console.log(`[cron/audit] auditing project=${projectId} url=${url}`);
        const summary = await fetchAndAuditUrl(url, projectId, userId, urlTarget._id.toString(), "watch");
        await UrlTarget.updateOne(
          { _id: urlTarget._id },
          { $set: { lastScannedAt: new Date() } }
        );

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
              consoleUrl: `${appUrl}/pulse`,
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

    // Keep project-level lastAuditedAt as max across all its URLs
    await Project.findByIdAndUpdate(projectId, { lastAuditedAt: new Date() });
  }

  console.log(`[cron/audit] done — audited: ${audited} errors: ${errors}`);
  return NextResponse.json({ audited, errors, results });
}
