import mongoose from "mongoose";

const AssetSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true }, // NEW
  name: { type: String, required: true },
  category: { 
    type: String, 
    enum: ["Logos", "Icons", "Illustrations", "Photos", "Other"],
    default: "Other" 
  },
  fileUrl: { type: String, required: true },
  fileHash: { type: String, required: true },
  fileSize: { type: Number, required: true },
  mimeType: { type: String, required: true },
  width: { type: Number },
  height: { type: Number },
  dominantColors: [{ type: String }],
  usageGuidelines: { type: String },
  tags: [{ type: String }],
  complianceResult: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

AssetSchema.index({ userId: 1, projectId: 1, category: 1 });
AssetSchema.index({ userId: 1, projectId: 1, name: 1 }, { unique: true });

export default mongoose.models.Asset || mongoose.model("Asset", AssetSchema);