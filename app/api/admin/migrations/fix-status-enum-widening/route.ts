import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { connectToDB } from "@/lib/mongoose";
import SuggestedFix from "@/models/SuggestedFix";
import CounselFix from "@/models/CounselFix";

/**
 * Fix-status enum widening backfill (Sprint 1).
 * Old enum: pending | applied | dismissed
 * New enum: suggested | approved | claimed_applied | applied | resolved | dismissed
 *
 * Only `pending` needs remapping → `suggested`. `applied` and `dismissed` are valid
 * in the new enum and are left untouched. No other legacy values exist.
 *
 * Run AFTER the schema deploy, BEFORE any UI that reads the new enum ships.
 * Idempotent: re-running finds zero `pending` rows and is a no-op.
 */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;

  const body = await req.json().catch(() => ({}));
  const dryRun = body.dryRun !== false; // default TRUE (safe-by-default)

  await connectToDB();

  const report = {
    dryRun,
    suggestedFix: { pendingFound: 0, remapped: 0 },
    counselFix:   { pendingFound: 0, remapped: 0 },
    errors: [] as string[],
  };

  try {
    report.suggestedFix.pendingFound = await SuggestedFix.countDocuments({ status: "pending" });
    report.counselFix.pendingFound   = await CounselFix.countDocuments({ status: "pending" });

    if (!dryRun) {
      const s = await SuggestedFix.updateMany({ status: "pending" }, { $set: { status: "suggested" } });
      const c = await CounselFix.updateMany({ status: "pending" }, { $set: { status: "suggested" } });
      report.suggestedFix.remapped = s.modifiedCount ?? 0;
      report.counselFix.remapped   = c.modifiedCount ?? 0;
    }
  } catch (err: any) {
    report.errors.push(err.message);
  }

  return NextResponse.json(report);
}
