import mongoose from "mongoose";

const AuditEventSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  action: { type: String, required: true },
  // e.g. "key.generated", "key.revoked", "data.deleted", "org.created", "member.invited"
  metadata: { type: Object },
  // projectId, orgId, email — no sensitive values
  ip: { type: String },
  createdAt: { type: Date, default: Date.now },
});

// SOC 2 — security audit logs retained for 365 days.
// Update expireAfterSeconds if retention policy changes.
AuditEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 31536000 });

export default mongoose.models.AuditEvent || mongoose.model("AuditEvent", AuditEventSchema);
