import { surfaceId, computeViolationIdentity } from "@/lib/vira/violationIdentity";
import {
  planScanReconciliation,
  planResolutions,
  type ReconcileContext,
  type ReconcileCounts,
  type ScanViolationInput,
  type ExistingViolation,
} from "@/lib/vira/violationReconcile";

export type { ScanViolationInput, ReconcileCounts } from "@/lib/vira/violationReconcile";

/**
 * Violation reconciliation engine (Mongo I/O around the pure planners in
 * violationReconcile.ts). All database access goes through an injectable
 * ViolationStore so the engine can be unit-tested with an in-memory fake.
 *
 * Two entry points call this against the same scan:
 *   - Pass 1 (saveAuditToHistory): violations known, NOT yet classified.
 *     runResolutionSweep = Boolean(urlId).
 *   - Pass 2 (patchAuditViolationClassifications): same violations, now carrying
 *     confidence/fixType. runResolutionSweep = false (scan set unchanged).
 *
 * Idempotency is per-scan, so Pass 2 / re-runs / backfill replay are all safe.
 */

/** The full database surface the engine needs — injectable for testing. */
export interface ViolationStore {
  findByKeys(projectId: string, keys: string[]): Promise<ExistingViolation[]>;
  bulkWrite(ops: any[]): Promise<void>;
  findOpen(projectId: string, urlId: string): Promise<Array<{ _id: unknown; violationKey: string }>>;
  resolveMany(ids: unknown[], now: Date): Promise<void>;
}

/**
 * Default store backed by the Violation model. Mongo imports are dynamic so that
 * importing this module never triggers lib/mongoose's import-time MONGODB_URI
 * check — keeps the engine importable in unit tests that inject a fake store.
 *
 * Exported so callers (e.g. the backfill route) can wrap it — the
 * SimulatedViolationStore composes it to read real state while writing nowhere.
 */
export function createMongoViolationStore(): ViolationStore {
  return {
    async findByKeys(projectId, keys) {
      const { connectToDB } = await import("@/lib/mongoose");
      const { default: Violation } = await import("@/models/Violation");
      await connectToDB();
      return (await Violation.find({ projectId, violationKey: { $in: keys } })
        .select("_id violationKey status lastSeenScanId")
        .lean()) as unknown as ExistingViolation[];
    },
    async bulkWrite(ops) {
      const { default: Violation } = await import("@/models/Violation");
      await Violation.bulkWrite(ops, { ordered: false });
    },
    async findOpen(projectId, urlId) {
      const { connectToDB } = await import("@/lib/mongoose");
      const { default: Violation } = await import("@/models/Violation");
      await connectToDB();
      return (await Violation.find({ projectId, urlId, status: { $in: ["open", "regressed"] } })
        .select("_id violationKey")
        .lean()) as unknown as Array<{ _id: unknown; violationKey: string }>;
    },
    async resolveMany(ids, now) {
      const { default: Violation } = await import("@/models/Violation");
      await Violation.updateMany(
        { _id: { $in: ids } },
        { $set: { status: "resolved", resolvedAt: now, resolvedVia: "scan" } }
      );
    },
  };
}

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
  /**
   * When true, computes planned operations and returns accurate would-be counts
   * but performs NO writes — skips both store.bulkWrite and store.resolveMany.
   *
   * SAFETY INVARIANT: dryRun === true ⇒ zero writes. The only two write calls
   * (bulkWrite, resolveMany) are each gated behind `!dryRun`. This is safe to run
   * against production data. Anyone adding a side-effecting write to this function
   * MUST keep it inside a `!dryRun` block, or explicitly contradict this contract
   * in their diff.
   */
  dryRun?: boolean;
}

export async function reconcileScanViolations(
  params: ReconcileParams,
  store: ViolationStore = createMongoViolationStore()
): Promise<ReconcileCounts> {
  const empty: ReconcileCounts = { created: 0, updated: 0, refreshed: 0, reappeared: 0, resolved: 0 };
  const { userId, projectId, urlId, targetType, targetIdentifier, scanId, scanViolations, runResolutionSweep } = params;
  const dryRun = params.dryRun ?? false;
  const now = params.now ?? new Date();

  // Violations are project-scoped; nothing to anchor to without a project.
  if (!projectId) return empty;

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

  const existing = await store.findByKeys(projectId, [...currentKeys]);
  const existingByKey = new Map(existing.map((e) => [e.violationKey, e]));

  const { ops, counts } = planScanReconciliation(ctx, identified, existingByKey);
  if (!dryRun && ops.length) await store.bulkWrite(ops); // WRITE — gated by !dryRun

  let resolved = 0;
  // Resolution sweep is ONLY valid for stable URL surfaces. Ad-hoc code/file scans
  // must never resolve siblings (a one-off snippet would falsely "resolve" everything).
  if (runResolutionSweep && urlId) {
    const openDocs = await store.findOpen(projectId, urlId);
    const toResolve = planResolutions(openDocs, currentKeys);
    resolved = toResolve.length; // would-be count, reported in dry-run too
    if (!dryRun && toResolve.length) await store.resolveMany(toResolve, now); // WRITE — gated by !dryRun
  }

  return { ...counts, resolved };
}
