import mongoose, { Schema } from "mongoose";

const UrlTargetSchema = new Schema(
  {
    userId:        { type: String, required: true, index: true },
    projectId:     { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    url:           { type: String, required: true },
    label:         { type: String, default: "" },
    addedAt:       { type: Date, default: Date.now },
    lastScannedAt: { type: Date },
    removedAt:     { type: Date, default: null },

    // Repo↔URL mapping (scan-fix-workflow §3 / mcp-violation-contract §open-3). Overrides
    // Project.defaultRepo for this surface. Drives the get_scan_results repoHint join,
    // which Vira performs server-side (pathMap kept private).
    repo: {
      repoOwner:     { type: String },
      repoName:      { type: String },
      defaultBranch: { type: String },
    },
    // URL-path → repo-file-path mapping. SHAPE NOT YET LOCKED — pending the Phase-3 repo↔URL
    // sub-diagnostic (contract §open-3). Typed loosely on purpose; do not depend on its
    // structure until that diagnostic locks. Only repoHint{repoOwner,repoName,filePath}
    // is consumed today.
    pathMap: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

// Partial unique — enforce only on active records, allows multiple
// soft-deleted records with same (projectId, url) for fresh re-adds
UrlTargetSchema.index(
  { projectId: 1, url: 1 },
  { unique: true, partialFilterExpression: { removedAt: null } }
);
// Query pattern: list URLs for a user/project
UrlTargetSchema.index({ userId: 1, projectId: 1 });

const UrlTarget =
  mongoose.models.UrlTarget ||
  mongoose.model("UrlTarget", UrlTargetSchema);

export default UrlTarget;
