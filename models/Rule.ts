import mongoose from "mongoose";

const RuleSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  name: { type: String, required: true },
  value: { type: String, required: true },
  category: {
    type: String,
    enum: ["Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"],
    default: "Other",
  },
  description: { type: String },
  properties: [{
    key:   { type: String, required: true },
    value: { type: String, required: true },
  }],
}, { timestamps: true });

RuleSchema.index({ userId: 1, projectId: 1, name: 1 }); // Compound index

export default mongoose.models.Rule || mongoose.model("Rule", RuleSchema);