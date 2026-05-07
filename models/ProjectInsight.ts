import mongoose from "mongoose";

const ProjectInsightSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
  userId: { type: String, required: true },
  insight: { type: String, required: true },
  context: {
    topOffender: { type: String },
    topCategory: { type: String },
    score: { type: Number },
    delta: { type: Number, default: null },
  },
  generatedAt: { type: Date, default: Date.now },
});

// TTL — MongoDB auto-deletes documents 24h after generatedAt
ProjectInsightSchema.index({ generatedAt: 1 }, { expireAfterSeconds: 86400 });
ProjectInsightSchema.index({ projectId: 1 });

export default mongoose.models.ProjectInsight ||
  mongoose.model("ProjectInsight", ProjectInsightSchema);
