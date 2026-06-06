import mongoose from "mongoose";

const AuditLogSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", index: true, required: false },
  urlId: { type: mongoose.Schema.Types.ObjectId, ref: "UrlTarget", index: true },
  target: { type: String, default: "System" },
  score: { type: Number, required: true },
  passed: { type: Number, required: true },
  failed: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now },
});

// SOC 2 — data retention policy: audit records expire after
// 90 days. Update expireAfterSeconds if retention policy changes.
AuditLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 });
AuditLogSchema.index({ userId: 1, projectId: 1, timestamp: -1 });

export default mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema);