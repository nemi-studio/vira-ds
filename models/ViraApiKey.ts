import mongoose from "mongoose";

const ViraApiKeySchema = new mongoose.Schema({
  userId:    { type: String, required: true, index: true },
  key:       { type: String, required: true, unique: true, index: true },
  projectId: { type: String, required: true },
  name:      { type: String, required: true },
}, { timestamps: true });

export default mongoose.models.ViraApiKey || mongoose.model("ViraApiKey", ViraApiKeySchema);
