import { connectToDB } from "@/lib/mongoose";
import Violation from "@/models/Violation";
import { surfaceId, computeViolationIdentity } from "@/lib/vira/violationIdentity";
import {
  planScanReconciliation,
  planResolutions,
  type ReconcileContext,
  type ReconcileCounts,
  type ScanViolationInput,
} from "@/lib/vira/violationReconcile";

export type { ScanViolationInput, ReconcileCounts } from "@/lib/vira/violationReconcile";

/**
 * Violation reconciliation engine (Mongo I/O around the pure planners in
 * violationReconcile.ts).
 *
 * Two entry points call this against the same scan:
 *   - Pass 1 (saveAuditToHistory): violations known, NOT yet classified.
 *     runResolutionSweep = Boolean(urlId).
 *   - Pass 2 (patchAuditViolationClassifications): same violations, now carrying
 *     confidence/fixType. runResolutionSweep = false (scan set unchanged).
 *
 * Idempotency is per-scan, so Pass 2 / re-runs / backfill replay are all safe.
 */

export interface ReconcileParams {
  userId: string;
  projectId?: string;
  urlId?: string;
  targetType: "code" | "url" | "file";
  targetIdentifier: string;
  scanId: string;
  scanViolations: ScanViolationInput[];
  runResolutionSweep: boolean;
  now?: Date;
}

export async function reconcileScanViolations(params: ReconcileParams): Promise<ReconcileCounts> {
  const empty: ReconcileCounts = { created: 0, updated: 0, refreshed: 0, reappeared: 0, resolved: 0 };
  const { userId, projectId, urlId, targetType, targetIdentifier, scanId, scanViolations, runResolutionSweep } = params;
  const now = params.now ?? new Date();

  // Violations are project-scoped; nothing to anchor to without a project.
  if (!projectId) return empty;

  await connectToDB();
  const surface = surfaceId(urlId, targetIdentifier);
  const ctx: ReconcileContext = { userId, projectId, surfaceId: surface, targetType, urlId, scanId, now };

  const identified = scanViolations
    .filter((v) => v && v.rule)
    .map((v) => ({
      v,
      id: computeViolationIdentity({
        projectId,
        surfaceId: surface,
        rule: v.rule,
        foundValue: v.foundValue,
        snippet: v.snippet,
        message: v.message,
      }),
    }));

  const currentKeys = new Set(identified.map((x) => x.id.violationKey));

  const existing = (await Violation.find({ projectId, violationKey: { $in: [...currentKeys] } })
    .select("_id violationKey status lastSeenScanId")
    .lean()) as unknown as Array<{ _id: unknown; violationKey: string; status: string; lastSeenScanId?: unknown }>;
  const existingByKey = new Map(existing.map((e) => [e.violationKey, e]));

  const { ops, counts } = planScanReconciliation(ctx, identified, existingByKey);
  if (ops.length) await Violation.bulkWrite(ops, { ordered: false });

  let resolved = 0;
  // Resolution sweep is ONLY valid for stable URL surfaces. Ad-hoc code/file scans
  // must never resolve siblings (a one-off snippet would falsely "resolve" everything).
  if (runResolutionSweep && urlId) {
    const openDocs = (await Violation.find({ projectId, urlId, status: { $in: ["open", "regressed"] } })
      .select("_id violationKey")
      .lean()) as unknown as Array<{ _id: unknown; violationKey: string }>;
    const toResolve = planResolutions(openDocs, currentKeys);
    if (toResolve.length) {
      await Violation.updateMany(
        { _id: { $in: toResolve } },
        { $set: { status: "resolved", resolvedAt: now, resolvedVia: "scan" } }
      );
      resolved = toResolve.length;
    }
  }

  return { ...counts, resolved };
}
