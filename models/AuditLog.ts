import mongoose, { Schema, models, model } from 'mongoose';

const AuditLogSchema = new Schema({
  target: { type: String, required: true }, // e.g., "URL: vira.tools" or "Code Sandbox"
  score: { type: Number, required: true },
  passed: { type: Number, required: true },
  failed: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now },
});

const AuditLog = models.AuditLog || model('AuditLog', AuditLogSchema);
export default AuditLog;