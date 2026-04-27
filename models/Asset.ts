import mongoose from "mongoose";

const AssetSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  category: { 
    type: String, 
    enum: ["Logos", "Icons", "Illustrations", "Photos", "Other"],
    default: "Other" 
  },
  fileUrl: { type: String, required: true },
  fileHash: { type: String, required: true }, // For drift detection
  fileSize: { type: Number, required: true }, // In bytes
  mimeType: { type: String, required: true },
  width: { type: Number },
  height: { type: Number },
  dominantColors: [{ type: String }], // Extracted color palette
  usageGuidelines: { type: String }, // Optional usage notes
  tags: [{ type: String }], // Searchable tags
}, { timestamps: true });

// Compound index for user-scoped queries
AssetSchema.index({ userId: 1, category: 1 });
AssetSchema.index({ userId: 1, name: 1 });

export default mongoose.models.Asset || mongoose.model("Asset", AssetSchema);