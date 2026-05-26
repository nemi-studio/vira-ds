import mongoose from "mongoose";

const ViraApiKeySchema = new mongoose.Schema({
  userId:     { type: String, required: true, index: true },
  // Stored as SHA-256 hex hash — never plaintext.
  key:        { type: String, required: true, unique: true, index: true },
  // First 12 chars of the original plaintext key, captured at creation for display.
  keyPreview: { type: String, default: "" },
  projectId:  { type: String, required: true },
  name:       { type: String, required: true },
  lastUsedAt: { type: Date },
}, { timestamps: true });

export default mongoose.models.ViraApiKey || mongoose.model("ViraApiKey", ViraApiKeySchema);
