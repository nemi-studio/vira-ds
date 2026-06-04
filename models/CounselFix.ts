import mongoose from "mongoose";

const CounselFixSchema = new mongoose.Schema(
  {
    projectId:            { type: String, required: true, index: true },
    batchId:              { type: String, required: true, index: true },
    auditHistoryId:       { type: String, index: true },
    tokenFound:           { type: String, required: true },
    suggestedReplacement: { type: String, default: "" },
    reason:               { type: String, default: "" },
    category:             { type: String, default: "Other" },
    status: {
      type: String,
      enum: ["pending", "applied", "dismissed"],
      default: "pending",
    },
    staleness: {
      type: String,
      enum: ["token_removed"],
    },
  },
  { timestamps: true }
);

CounselFixSchema.index({ projectId: 1, batchId: 1 });

export default mongoose.models.CounselFix ||
  mongoose.model("CounselFix", CounselFixSchema);
