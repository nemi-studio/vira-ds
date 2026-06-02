import mongoose from "mongoose";

const AccessLogSchema = new mongoose.Schema({
  userId:       { type: String, required: true, index: true },
  projectId:    { type: String, index: true },
  action:       { type: String, required: true },
  resource:     { type: String },
  ipAddress:    { type: String },
  userAgent:    { type: String },
  status:       { type: String, enum: ["success", "error", "denied"], required: true },
  errorMessage: { type: String },
  metadata:     { type: mongoose.Schema.Types.Mixed },
  timestamp:    { type: Date, default: Date.now, index: true },
});

// SOC 2 — logs expire after 90 days.
AccessLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 });

AccessLogSchema.index({ userId: 1, timestamp: -1 });
AccessLogSchema.index({ userId: 1, action: 1, timestamp: -1 });

export default mongoose.models.AccessLog ||
  mongoose.model("AccessLog", AccessLogSchema);
