import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import UrlTarget from "@/models/UrlTarget";
import AuditHistory from "@/models/AuditHistory";
import AuditLog from "@/models/AuditLog";

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;

  const body = await req.json().catch(() => ({}));
  const dryRun = body.dryRun !== false;  // default TRUE (safe-by-default)

  await connectToDB();

  const report = {
    dryRun,
    projectsScanned: 0,
    urlTargetsCreated: 0,
    urlTargetsSkipped: 0,   // already existed
    auditHistoryBackfilled: 0,
    auditLogBackfilled: 0,
    errors: [] as string[],
  };

  const projects = await Project.find({
    monitoredUrl: { $exists: true, $ne: "" },
  }).lean<Array<{ _id: any; userId: string; monitoredUrl: string; lastAuditedAt?: Date }>>();

  for (const project of projects) {
    report.projectsScanned++;
    const projectId = project._id;
    const url = project.monitoredUrl.trim();

    try {
      // Check if UrlTarget already exists for this (projectId, url)
      let urlTarget = await UrlTarget.findOne({ projectId, url, removedAt: null });

      if (!urlTarget) {
        if (!dryRun) {
          urlTarget = await UrlTarget.create({
            userId: project.userId,
            projectId,
            url,
            label: "",
            addedAt: new Date(),
            lastScannedAt: project.lastAuditedAt ?? null,
          });
        }
        report.urlTargetsCreated++;
      } else {
        report.urlTargetsSkipped++;
      }

      // Backfill AuditHistory urlId
      const historyMatch = await AuditHistory.find({
        projectId,
        targetIdentifier: url,
        urlId: { $exists: false },
      }).select("_id").lean();

      if (historyMatch.length > 0 && !dryRun && urlTarget) {
        await AuditHistory.updateMany(
          { _id: { $in: historyMatch.map((h) => h._id) } },
          { $set: { urlId: urlTarget._id } }
        );
      }
      report.auditHistoryBackfilled += historyMatch.length;

      // Backfill AuditLog urlId
      const logMatch = await AuditLog.find({
        projectId,
        target: url,
        urlId: { $exists: false },
      }).select("_id").lean();

      if (logMatch.length > 0 && !dryRun && urlTarget) {
        await AuditLog.updateMany(
          { _id: { $in: logMatch.map((l) => l._id) } },
          { $set: { urlId: urlTarget._id } }
        );
      }
      report.auditLogBackfilled += logMatch.length;
    } catch (err: any) {
      report.errors.push(`Project ${projectId}: ${err.message}`);
    }
  }

  return NextResponse.json(report);
}
