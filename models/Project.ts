import mongoose from "mongoose";

const ProjectSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String },
  isDefault: { type: Boolean, default: false },
  monitoredUrl: { type: String, default: "" },
  scheduleEnabled: { type: Boolean, default: false },
  scheduleFrequency: { type: String, enum: ["daily", "weekly"], default: "weekly" },
  lastAuditedAt: { type: Date },
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation" },

  // Repo↔code mapping for H3/H5 apply (scan-fix-workflow). defaultBranch is detected from
  // repo metadata — kills the hardcoded "main" assumption. Per-URL override lives on UrlTarget.repo.
  defaultRepo: {
    repoOwner:     { type: String },
    repoName:      { type: String },
    defaultBranch: { type: String },
  },
}, { timestamps: true });

// Ensure each user has at least one default project
ProjectSchema.index({ userId: 1, isDefault: 1 });

export default mongoose.models.Project || mongoose.model("Project", ProjectSchema);