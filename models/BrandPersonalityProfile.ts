import mongoose from "mongoose";

const DimensionSchema = new mongoose.Schema(
  {
    axis: { type: String, required: true },        // e.g. "formal ←→ playful"
    leftPole: { type: String, required: true },    // e.g. "formal"
    rightPole: { type: String, required: true },   // e.g. "playful"
    brandPosition: { type: Number, required: true, min: 0, max: 1 },
    tolerance: { type: Number, required: true, min: 0, max: 1 },
  },
  { _id: false }
);

const ChannelToneSchema = new mongoose.Schema(
  {
    channel: { type: String, required: true }, // "social" | "whitepaper" | "email" | "general"
    permittedTone: [{ type: String }],
    prohibitedTone: [{ type: String }],
  },
  { _id: false }
);

const BrandPersonalityProfileSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    userId: { type: String, required: true, index: true },

    // Bipolar personality dimensions — each value 0-1 (0 = left pole, 1 = right pole)
    dimensions: { type: [DimensionSchema], default: [] },

    // What the brand looks and doesn't look like
    visualLanguage: {
      descriptors: { type: [String], default: [] },
      antiDescriptors: { type: [String], default: [] },
    },

    // Tone expectations per channel
    channelTones: { type: [ChannelToneSchema], default: [] },
  },
  { timestamps: true }
);

// One profile per project
BrandPersonalityProfileSchema.index({ projectId: 1, userId: 1 }, { unique: true });

export default mongoose.models.BrandPersonalityProfile ||
  mongoose.model("BrandPersonalityProfile", BrandPersonalityProfileSchema);
