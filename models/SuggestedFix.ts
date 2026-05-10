import mongoose from "mongoose";

const SuggestedFixSchema = new mongoose.Schema({
  userId:         { type: String, required: true, index: true },
  projectId:      { type: mongoose.Schema.Types.ObjectId, ref: "Project", index: true },
  auditHistoryId: { type: mongoose.Schema.Types.ObjectId, ref: "AuditHistory" },

  source: {
    type: String,
    enum: ["code", "url", "file"],
    required: true,
  },
  targetUrl: { type: String },

  fixes: [{
    violation:    { type: String, required: true },
    diff:         { type: String },
    linesChanged: { type: Number, default: 0 },
  }],
  fixedCode: { type: String, required: true },
  summary: {
    total:   { type: Number, required: true },
    applied: { type: Number, required: true },
    skipped: { type: Number, required: true },
  },

  status: {
    type: String,
    enum: ["pending", "applied", "dismissed"],
    default: "pending",
    index: true,
  },
  prUrl:    { type: String },
  prBranch: { type: String },

}, { timestamps: true });

SuggestedFixSchema.index({ userId: 1, projectId: 1, createdAt: -1 });
SuggestedFixSchema.index({ userId: 1, status: 1, createdAt: -1 });

// SOC 2 — 90-day data retention
SuggestedFixSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7776000 });

export default mongoose.models.SuggestedFix || mongoose.model("SuggestedFix", SuggestedFixSchema);
