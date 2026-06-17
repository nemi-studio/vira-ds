import mongoose from "mongoose";
import { FIX_STATES, APPLIED_VIA } from "@/lib/vira/lifecycle";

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
      enum: [...FIX_STATES],
      default: "suggested",
    },
    staleness: {
      type: String,
      enum: ["token_removed"],
    },
    // Apply provenance
    appliedVia:  { type: String, enum: [...APPLIED_VIA] },
    appliedBy:   { type: String },
    appliedAt:   { type: Date },
    externalRef: { type: String },
  },
  { timestamps: true }
);

CounselFixSchema.index({ projectId: 1, batchId: 1 });

export default mongoose.models.CounselFix ||
  mongoose.model("CounselFix", CounselFixSchema);
