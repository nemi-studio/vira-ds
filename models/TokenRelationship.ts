import mongoose from "mongoose";

const TokenRelationshipSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    sourceTokenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rule",
      required: true,
    },
    targetTokenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rule",
      required: true,
    },
    relationshipType: {
      type: String,
      enum: ["works_well_with", "doesnt_work_with", "derived_from"],
      required: true,
    },
  },
  { timestamps: true }
);

TokenRelationshipSchema.index({ userId: 1, projectId: 1 });
TokenRelationshipSchema.index({ sourceTokenId: 1 });
TokenRelationshipSchema.index({ targetTokenId: 1 });

export default mongoose.models.TokenRelationship ||
  mongoose.model("TokenRelationship", TokenRelationshipSchema);
