import mongoose from "mongoose";

const GitHubConnectionSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  accessToken: { type: String, required: true },
  githubUserId: { type: Number },
  githubUsername: { type: String },
  githubEmail: { type: String },
}, { timestamps: true });

delete mongoose.models.GitHubConnection;
export default mongoose.model("GitHubConnection", GitHubConnectionSchema);
