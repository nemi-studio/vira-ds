import mongoose, { Schema, model, models } from "mongoose";

const RuleSchema = new Schema({
  name: { type: String, required: true },
  property: { type: String, required: true },
  value: { type: String, required: true },
  category: { type: String, default: "General" }, 
}, { timestamps: true });

// This line is crucial: it checks if the model exists before creating it
// to prevent "OverwriteModelError" during Next.js hot reloads.
const Rule = models.Rule || model("Rule", RuleSchema);

export default Rule;