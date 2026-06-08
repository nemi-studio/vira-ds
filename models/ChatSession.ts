import mongoose from "mongoose";

const MessageSchema = new mongoose.Schema({
  role:      { type: String, enum: ["user", "assistant", "system"], required: true },
  content:   { type: String, default: "" },
  type:      { type: String },
  data:      { type: mongoose.Schema.Types.Mixed },
  fixData:   { type: mongoose.Schema.Types.Mixed },
  scanSummary: { type: mongoose.Schema.Types.Mixed },
  hidden:    { type: Boolean },
  createdAt: { type: Date, default: Date.now },
});

const ChatSessionSchema = new mongoose.Schema({
  userId:            { type: String, required: true, index: true },
  projectId:         { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  title:             { type: String, default: null },
  titleManuallySet:  { type: Boolean, default: false },
  messages:          [MessageSchema],
  messageCount:      { type: Number, default: 0 },
  archived:          { type: Boolean, default: false, index: true },
  archivedAt:        { type: Date },
}, { timestamps: true });

// Primary query index for sessions list (project-scoped, sorted by activity)
ChatSessionSchema.index({ userId: 1, projectId: 1, updatedAt: -1 });
// Retained for archived-aware queries
ChatSessionSchema.index({ userId: 1, projectId: 1, archived: 1, updatedAt: -1 });
ChatSessionSchema.index({ userId: 1, archived: 1 });
ChatSessionSchema.index({ archivedAt: 1 }, { expireAfterSeconds: 2592000 });

export default mongoose.models.ChatSession || mongoose.model("ChatSession", ChatSessionSchema);
