import mongoose from "mongoose";

const SyncMetaSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    syncId: { type: String, required: true, unique: true },
    tokenCount: { type: Number, required: true },
    inferenceStatus: {
      type: String,
      enum: ["pending", "processing", "complete", "failed"],
      default: "pending",
      index: true,
    },
    completedAt: { type: Date },
    bannerDismissedAt: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.models.SyncMeta ||
  mongoose.model("SyncMeta", SyncMetaSchema);
