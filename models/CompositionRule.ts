import mongoose from "mongoose";

const CompositionRuleSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },

    type: {
      type: String,
      enum: ["hierarchy", "spacing", "density", "element_usage", "typography_pairing"],
      required: true,
    },

    // The method Vira uses to evaluate this rule.
    // e.g. "relative_size_ratio" | "proximity_analysis" | "negative_space_ratio" |
    //      "saturation_analysis" | "font_family_detection"
    checkMethod: { type: String, required: true },

    parameters: {
      threshold: { type: Number },
      element: { type: String },
      condition: { type: String },
      minimumClearSpace: { type: String },
      permittedPairings: [[{ type: String }]],
      dominanceLimit: { type: Number, min: 0, max: 1 },
    },

    // 'observation' is Layer C only — compositional rules are error or warning
    severity: {
      type: String,
      enum: ["error", "warning"],
      required: true,
      default: "warning",
    },

    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

CompositionRuleSchema.index({ userId: 1, projectId: 1 });
CompositionRuleSchema.index({ userId: 1, projectId: 1, type: 1 });

export default mongoose.models.CompositionRule ||
  mongoose.model("CompositionRule", CompositionRuleSchema);
