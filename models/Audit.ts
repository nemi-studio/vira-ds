import mongoose from "mongoose";

const AuditSchema = new mongoose.Schema({
  url: String,
  score: Number,
  passed: Number,
  failed: Number,
  results: Array,
}, { timestamps: true });

export default mongoose.models.Audit || mongoose.model("Audit", AuditSchema);