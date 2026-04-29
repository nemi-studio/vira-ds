import { config } from "dotenv";
import { resolve } from "path";

// Load env before imports
config({ path: resolve(process.cwd(), ".env.local") });

import mongoose from "mongoose";
import Subscription from "../models/Subscription";

async function updateFreeTierLimits() {
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error("MONGODB_URI not found");
    }

    await mongoose.connect(mongoUri);
    console.log("Connected to MongoDB");

    // Update all free tier subscriptions to have 3 project limit
    const result = await Subscription.updateMany(
      { plan: "free" },
      { $set: { projectLimit: 3 } }
    );

    console.log(`Updated ${result.modifiedCount} free tier subscriptions to 3 project limit`);

    await mongoose.disconnect();
    console.log("Done!");
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

updateFreeTierLimits();