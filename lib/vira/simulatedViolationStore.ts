import type { ViolationStore } from "@/lib/vira/violationEngine";
import type { ExistingViolation } from "@/lib/vira/violationReconcile";

/**
 * In-memory ViolationStore for accurate backfill DRY-RUNS.
 *
 * The engine-level `dryRun` flag performs no writes — correct for a single scan,
 * but a backfill is a *stateful chronological replay*: each scan's writes become
 * the next scan's reads. A no-write dry-run therefore can't simulate a multi-scan
 * replay (every recurrence looks new; nothing ever updates or resolves).
 *
 * This store solves that: it READS real state through the wrapped base store, but
 * applies all WRITES to an in-memory overlay instead of Mongo. Replaying scans
 * through it accumulates state exactly as a real run would — so the dry-run
 * returns accurate cross-scan would-be counts while touching nothing in the DB.
 *
 * SAFETY: bulkWrite/resolveMany never call the base store — they only mutate the
 * in-memory overlay. The base store is used for reads (findByKeys/findOpen) only.
 */
export class SimulatedViolationStore implements ViolationStore {
  private simByKey = new Map<string, ExistingViolation>();
  private idToKey = new Map<string, string>();
  private synth = 0;

  constructor(private base: ViolationStore) {}

  async findByKeys(projectId: string, keys: string[]): Promise<ExistingViolation[]> {
    // Seed the overlay from real state the first time we see each key.
    const real = await this.base.findByKeys(projectId, keys);
    for (const r of real) {
      if (!this.simByKey.has(r.violationKey)) {
        this.simByKey.set(r.violationKey, { ...r });
        this.idToKey.set(String(r._id), r.violationKey);
      }
    }
    const out: ExistingViolation[] = [];
    for (const k of keys) {
      const rec = this.simByKey.get(k);
      if (rec) out.push(rec);
    }
    return out;
  }

  async bulkWrite(ops: any[]): Promise<void> {
    for (const op of ops) {
      const u = op?.updateOne;
      if (!u) continue;

      if (u.update?.$setOnInsert) {
        // New violation (planner only emits $setOnInsert for keys it saw as absent).
        const ins = u.update.$setOnInsert;
        if (!this.simByKey.has(ins.violationKey)) {
          const _id = `sim-${this.synth++}`;
          this.simByKey.set(ins.violationKey, {
            _id,
            violationKey: ins.violationKey,
            status: ins.status,
            lastSeenScanId: ins.lastSeenScanId,
            projectId: ins.projectId,
            urlId: ins.urlId,
          });
          this.idToKey.set(_id, ins.violationKey);
        }
      } else if (u.update?.$set && u.filter?._id != null) {
        // Update / same-scan refresh of an existing record (filtered by _id).
        const key = this.idToKey.get(String(u.filter._id));
        const rec = key ? this.simByKey.get(key) : undefined;
        if (rec) {
          const set = u.update.$set;
          if (set.status !== undefined) rec.status = set.status;
          if (set.lastSeenScanId !== undefined) rec.lastSeenScanId = set.lastSeenScanId;
        }
      }
    }
  }

  async findOpen(projectId: string, urlId: string): Promise<Array<{ _id: unknown; violationKey: string }>> {
    const real = await this.base.findOpen(projectId, urlId);
    // Real opens minus any the overlay has since resolved.
    const out = real.filter((r) => {
      const sim = this.simByKey.get(r.violationKey);
      return !sim || sim.status === "open" || sim.status === "regressed";
    });
    // Plus violations the overlay opened this replay (inserts carry projectId/urlId).
    for (const rec of this.simByKey.values()) {
      if (
        rec.projectId === projectId &&
        rec.urlId === urlId &&
        (rec.status === "open" || rec.status === "regressed") &&
        !real.some((r) => r.violationKey === rec.violationKey)
      ) {
        out.push({ _id: rec._id, violationKey: rec.violationKey });
      }
    }
    return out;
  }

  async resolveMany(ids: unknown[]): Promise<void> {
    for (const id of ids) {
      const key = this.idToKey.get(String(id));
      const rec = key ? this.simByKey.get(key) : undefined;
      if (rec) rec.status = "resolved";
    }
  }
}
