import mongoose from "mongoose";

const optionalTolerance = { type: Number, min: 0, max: 100, default: null };

const BrandContextSchema = new mongoose.Schema({
  projectId:   { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
  userId:      { type: String, required: true, index: true },
  name:        { type: String, required: true },
  description: { type: String },
  startDate:   { type: Date, required: true },
  endDate:     { type: Date, required: true },
  active:      { type: Boolean, default: true },
  tolerances: {
    Colors:     optionalTolerance,
    Typography: optionalTolerance,
    Size:       optionalTolerance,
    Spacing:    optionalTolerance,
    Radius:     optionalTolerance,
    Motion:     optionalTolerance,
    Other:      optionalTolerance,
  },
  createdAt: { type: Date, default: Date.now },
});

// Efficient "what context is active right now?" queries
BrandContextSchema.index({ projectId: 1, active: 1, startDate: 1, endDate: 1 });

export default mongoose.models.BrandContext ||
  mongoose.model("BrandContext", BrandContextSchema);
