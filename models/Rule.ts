import mongoose from "mongoose";

const RuleSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true }, // ← NEW
  name: { type: String, required: true },
  category: { type: String, default: "General" },
  property: { type: String, required: true },
  value: { type: String, required: true },
}, { timestamps: true });

// Compound index for user-scoped upserts
RuleSchema.index({ userId: 1, name: 1, property: 1 });

export default mongoose.models.Rule || mongoose.model("Rule", RuleSchema);