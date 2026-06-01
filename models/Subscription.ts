import mongoose from "mongoose";

const SubscriptionSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  stripeCustomerId: { type: String, required: true },
  stripeSubscriptionId: { type: String },
  stripePriceId: { type: String },
  plan: { 
    type: String, 
    enum: ["free", "pro", "enterprise"],
    default: "free" 
  },
  status: {
    type: String,
    enum: ["active", "canceled", "past_due", "trialing"],
    default: "active"
  },
  currentPeriodEnd: { type: Date },
  projectLimit: { type: Number, default: 1 }, // Free: 1, Pro: 999, Enterprise: 9999
}, { timestamps: true });

export default mongoose.models.Subscription || mongoose.model("Subscription", SubscriptionSchema);