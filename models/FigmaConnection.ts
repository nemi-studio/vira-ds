import mongoose from "mongoose";

const FigmaConnectionSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  accessToken: { type: String, required: true },
  refreshToken: { type: String },
  expiresAt: { type: Date },
  figmaUserId: { type: String },
  figmaEmail: { type: String },
  lastSyncedAt: { type: Date },
  selectedFileKeys: [{ type: String }],
  figmaPat: { type: String, default: null },
}, { timestamps: true });

// Delete cached model to force recompile with latest schema
delete mongoose.models.FigmaConnection;
export default mongoose.model("FigmaConnection", FigmaConnectionSchema);