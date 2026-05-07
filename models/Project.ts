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
}, { timestamps: true });

// Ensure each user has at least one default project
ProjectSchema.index({ userId: 1, isDefault: 1 });

export default mongoose.models.Project || mongoose.model("Project", ProjectSchema);