import mongoose from "mongoose";

const RelationshipSuggestionSchema = new mongoose.Schema(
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
    status: {
      type: String,
      enum: ["pending", "accepted", "dismissed", "saved"],
      default: "pending",
      index: true,
    },
    syncId: { type: String, required: true, index: true },
    confidence: {
      type: String,
      enum: ["high", "medium", "low"],
      required: true,
    },
    rationale: { type: String, required: true },
    accessibilityNote: { type: String },
    styleNote: { type: String },
  },
  { timestamps: true }
);

RelationshipSuggestionSchema.index({ userId: 1, projectId: 1, status: 1 });
RelationshipSuggestionSchema.index({ projectId: 1, syncId: 1 });

export default mongoose.models.RelationshipSuggestion ||
  mongoose.model("RelationshipSuggestion", RelationshipSuggestionSchema);
