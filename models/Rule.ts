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

  // ── Three-layer brand judgement extensions ───────────────────────────────────

  // Which judgement layer this rule belongs to. Defaults to 'A' (token rules)
  // for all existing documents so nothing breaks.
  ruleLayer: {
    type: String,
    enum: ["A", "B", "C"],
    default: "A",
  },

  // How hard this rule is enforced. Layer C rules are always 'observation'.
  severity: {
    type: String,
    enum: ["error", "warning", "observation"],
    default: "error",
  },

  // Layer A extension — usage context for the token
  usage: {
    appliesTo: [{ type: String }],     // e.g. ["button", "badge"]
    neverUse: [{ type: String }],      // e.g. ["body text"]
    dominanceLimit: { type: Number, min: 0, max: 1 }, // max proportion of composition
  },

  // Layer B — compositional rule definition (inline; dedicated model preferred for complex rules)
  compositional: {
    type: {
      type: String,
      enum: ["hierarchy", "spacing", "density", "element_usage", "typography_pairing"],
    },
    checkMethod: { type: String },
    threshold: { type: Number },
    element: { type: String },
    condition: { type: String },
    permittedPairings: [[{ type: String }]],
  },

  // Layer C — gestalt / personality rule definition
  gestalt: {
    type: {
      type: String,
      enum: ["personality", "visual_language", "tone"],
    },
  },
}, { timestamps: true });

RuleSchema.index({ userId: 1, projectId: 1, name: 1 }, { unique: true });
RuleSchema.index({ userId: 1, projectId: 1, ruleLayer: 1 });

export default mongoose.models.Rule || mongoose.model("Rule", RuleSchema);