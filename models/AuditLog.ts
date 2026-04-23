import mongoose from "mongoose";

const AuditLogSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true }, // ← NEW
  target: { type: String, default: "System" },
  score: { type: Number, required: true },
  passed: { type: Number, required: true },
  failed: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now },
});

export default mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema);