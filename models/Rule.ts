import mongoose, { Schema, model, models } from "mongoose";

const RuleSchema = new mongoose.Schema({
  name: String,
  category: String,
  property: String,
  value: String,
}, { timestamps: true }); // This adds createdAt and updatedAt automatically

// This line is crucial: it checks if the model exists before creating it
// to prevent "OverwriteModelError" during Next.js hot reloads.
const Rule = models.Rule || model("Rule", RuleSchema);

export default Rule;