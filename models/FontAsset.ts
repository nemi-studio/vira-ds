import mongoose from "mongoose";

const FontAssetSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    family: { type: String, required: true },
    weight: { type: Number, required: true, min: 100, max: 900 },
    style: { type: String, enum: ["normal", "italic"], required: true },
    format: { type: String, enum: ["woff2", "woff"], required: true },
    blobUrl: { type: String, required: true },
    fileName: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

FontAssetSchema.index({ userId: 1, projectId: 1 });
FontAssetSchema.index({ userId: 1, projectId: 1, family: 1 });

export default mongoose.models.FontAsset ||
  mongoose.model("FontAsset", FontAssetSchema);
