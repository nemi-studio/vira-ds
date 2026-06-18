import type { ViolationIdentity } from "@/lib/vira/violationIdentity";

/**
 * Pure reconciliation planning — NO database access, NO side-effectful imports.
 * Kept separate from violationEngine.ts (which does the Mongo I/O) so this logic
 * is unit-testable with plain objects. See violationEngine.ts for the wiring.
 */

export interface ScanViolationInput {
  rule: string;
  category?: string | null;
  severity?: string | null;
  message?: string | null;
  suggestion?: string | null;
  deviation?: number | null;
  foundValue?: string | null;
  lineNumber?: number | null;
  confidence?: number | null;
  fixType?: string | null;
  snippet?: string | null;
}

export interface ReconcileContext {
  userId: string;
  projectId: string;
  surfaceId: string;
  targetType: "code" | "url" | "file";
  urlId?: string;
  scanId: string;
  now: Date;
}

export interface ExistingViolation {
  _id: unknown;
  violationKey: string;
  status: string;
  lastSeenScanId?: unknown;
  // Optional surface metadata — populated on records the SimulatedViolationStore
  // inserts during a dry-run replay, so it can scope its own resolution sweep.
  projectId?: string;
  urlId?: string;
}

export interface ReconcileCounts {
  created: number;
  updated: number;
  refreshed: number; // same-scan descriptor refresh (idempotent path)
  reappeared: number; // resolved → regressed
  resolved: number;
}

/** Drop undefined keys; also drop null classification fields so Pass-1 never clobbers them. */
function compactDescriptor(v: ScanViolationInput): Record<string, unknown> {
  const out: Record<string, unknown> = {
    rule: v.rule,
    category: v.category,
    severity: v.severity,
    message: v.message,
    suggestion: v.suggestion,
    foundValue: v.foundValue,
    lineNumber: v.lineNumber,
    deviation: v.deviation,
  };
  if (v.confidence != null) out.confidence = v.confidence;
  if (v.fixType != null) out.fixType = v.fixType;
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/**
 * Turn a scan's violations + currently-stored matches into bulkWrite operations.
 * Idempotent per scanId: a violation already stamped with this scan is only
 * descriptor-refreshed (no occurrenceCount inc, no lastSeen move, no transition).
 */
export function planScanReconciliation(
  ctx: ReconcileContext,
  identified: Array<{ v: ScanViolationInput; id: ViolationIdentity }>,
  existingByKey: Map<string, ExistingViolation>
): { ops: any[]; counts: Omit<ReconcileCounts, "resolved"> } {
  const ops: any[] = [];
  const counts = { created: 0, updated: 0, refreshed: 0, reappeared: 0 };

  for (const { v, id } of identified) {
    const descriptor = compactDescriptor(v);
    const existing = existingByKey.get(id.violationKey);

    if (!existing) {
      ops.push({
        updateOne: {
          filter: { projectId: ctx.projectId, violationKey: id.violationKey },
          update: {
            $setOnInsert: {
              userId: ctx.userId,
              projectId: ctx.projectId,
              violationKey: id.violationKey,
              keyStrategy: id.keyStrategy,
              surfaceId: ctx.surfaceId,
              targetType: ctx.targetType,
              ...(ctx.urlId ? { urlId: ctx.urlId } : {}),
              ...descriptor,
              status: "open",
              firstSeenScanId: ctx.scanId,
              firstSeenAt: ctx.now,
              lastSeenScanId: ctx.scanId,
              lastSeenAt: ctx.now,
              occurrenceCount: 1,
            },
          },
          upsert: true,
        },
      });
      counts.created++;
      continue;
    }

    const sameScan = String(existing.lastSeenScanId) === String(ctx.scanId);
    if (sameScan) {
      ops.push({ updateOne: { filter: { _id: existing._id }, update: { $set: { ...descriptor } } } });
      counts.refreshed++;
      continue;
    }

    const set: Record<string, unknown> = { ...descriptor, lastSeenScanId: ctx.scanId, lastSeenAt: ctx.now };
    if (existing.status === "resolved") {
      set.status = "regressed";
      counts.reappeared++;
    }
    ops.push({ updateOne: { filter: { _id: existing._id }, update: { $set: set, $inc: { occurrenceCount: 1 } } } });
    counts.updated++;
  }

  return { ops, counts };
}

/** Which currently-open violations are absent from this scan → should be resolved. */
export function planResolutions(
  openDocs: Array<{ _id: unknown; violationKey: string }>,
  currentKeys: Set<string>
): unknown[] {
  return openDocs.filter((d) => !currentKeys.has(d.violationKey)).map((d) => d._id);
}
