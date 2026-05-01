import mongoose from "mongoose";

delete (mongoose.models as any).SlackConnection;

const SlackConnectionSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  webhookUrl: { type: String, required: true },
  channelName: { type: String, default: "" },
}, { timestamps: true });

export default mongoose.model("SlackConnection", SlackConnectionSchema);
