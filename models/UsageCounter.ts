import mongoose, { Schema } from "mongoose";

const UsageCounterSchema = new Schema(
  {
    userId: { type: String, required: true },
    month: { type: String, required: true },   // "YYYY-MM" format
    sessionsCreated: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Compound unique index — one counter per (user, month)
UsageCounterSchema.index({ userId: 1, month: 1 }, { unique: true });

// TTL: 90 days from createdAt — keeps ~3 months of history
UsageCounterSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7_776_000 });

const UsageCounter =
  mongoose.models.UsageCounter ||
  mongoose.model("UsageCounter", UsageCounterSchema);

export default UsageCounter;
