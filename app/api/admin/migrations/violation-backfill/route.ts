import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { connectToDB } from "@/lib/mongoose";
import AuditHistory from "@/models/AuditHistory";
import { reconcileScanViolations } from "@/lib/vira/violationEngine";

// One-time backfill: replay every AuditHistory's inline violations[] into the
// durable Violation collection, reconstructing cross-scan resolution state.
//
// Safe to re-run (reconcileScanViolations is idempotent per scanId). Dry-run by
// default — POST { "dryRun": false } to write. Optional { "projectId": "..." } to
// scope an incremental run.
//
// IMPORTANT: scans are replayed in chronological (createdAt asc) order so that a
// violation present in scan N and absent in scan N+1 is correctly resolved. Each
// reconcile is stamped with the scan's own createdAt (not the migration run time).

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;

  const body = await req.json().catch(() => ({}));
  const dryRun = body.dryRun !== false; // default TRUE (safe-by-default)
  const projectFilter = body.projectId ? { projectId: body.projectId } : {};

  await connectToDB();

  const report = {
    dryRun,
    scansProcessed: 0,
    violationsSeen: 0,
    created: 0,
    updated: 0,
    refreshed: 0,
    reappeared: 0,
    resolved: 0,
    errors: [] as string[],
  };

  const cursor = AuditHistory.find(projectFilter)
    .sort({ createdAt: 1 })
    .select("_id userId projectId urlId targetType targetIdentifier violations createdAt")
    .lean()
    .cursor();

  for await (const scanDoc of cursor) {
    const scan = scanDoc as any;
    report.scansProcessed++;
    const violations = scan.violations ?? [];
    report.violationsSeen += violations.length;

    if (dryRun) continue;

    try {
      const counts = await reconcileScanViolations({
        userId: scan.userId,
        projectId: scan.projectId?.toString(),
        urlId: scan.urlId?.toString(),
        targetType: scan.targetType,
        targetIdentifier: scan.targetIdentifier,
        scanId: scan._id.toString(),
        scanViolations: violations,
        runResolutionSweep: Boolean(scan.urlId),
        now: scan.createdAt ? new Date(scan.createdAt) : undefined,
      });
      report.created += counts.created;
      report.updated += counts.updated;
      report.refreshed += counts.refreshed;
      report.reappeared += counts.reappeared;
      report.resolved += counts.resolved;
    } catch (e: any) {
      report.errors.push(`Scan ${scan._id}: ${e?.message ?? String(e)}`);
    }
  }

  return NextResponse.json(report);
}
