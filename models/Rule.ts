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
  // Layer 1 = Core (non-negotiable), 2 = System (configurable), 3 = Expression (campaign-flexible)
  layer: { type: Number, enum: [1, 2, 3], default: 2 },
  // null = inherit from ProjectTolerance; 0 = exact match required
  tolerance: { type: Number, min: 0, max: 100, default: null },
}, { timestamps: true });

RuleSchema.index({ userId: 1, projectId: 1, name: 1 }); // Compound index

export default mongoose.models.Rule || mongoose.model("Rule", RuleSchema);