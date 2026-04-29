import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Subscription from "@/models/Subscription";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();

    let subscription = await Subscription.findOne({ userId });

    // Create default free subscription if none exists
    if (!subscription) {
      subscription = await Subscription.create({
        userId,
        stripeCustomerId: `temp_${userId}`, // Will be replaced on first checkout
        plan: "free",
        status: "active",
        projectLimit: 1,
      });
    }

    return NextResponse.json(subscription);
  } catch (error: any) {
    console.error("Failed to fetch subscription:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}