import mongoose from "mongoose";

const MembershipSchema = new mongoose.Schema({
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation", required: true, index: true },
  userId: { type: String, index: true }, // null when invite is pending
  email: { type: String, required: true },
  role: { type: String, enum: ["owner", "member"], required: true },
  status: { type: String, enum: ["active", "invited", "revoked"], default: "active" },
  createdAt: { type: Date, default: Date.now },
});

MembershipSchema.index({ orgId: 1, email: 1 }, { unique: true });

export default mongoose.models.Membership || mongoose.model("Membership", MembershipSchema);
