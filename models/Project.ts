import mongoose from "mongoose";

const ProjectSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String },
  isDefault: { type: Boolean, default: false },
  monitoredUrl: { type: String, default: "" },
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation" },
}, { timestamps: true });

// Ensure each user has at least one default project
ProjectSchema.index({ userId: 1, isDefault: 1 });

export default mongoose.models.Project || mongoose.model("Project", ProjectSchema);