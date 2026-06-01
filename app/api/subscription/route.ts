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

    // Create default free subscription if none exists.
    // stripeCustomerId is required by the schema but is only available after Stripe
    // is configured. If the create fails (e.g. ValidationError on stripeCustomerId),
    // return a synthetic free-tier object so the paywall UI renders correctly without
    // a 500 crashing the page.
    if (!subscription) {
      try {
        subscription = await Subscription.create({
          userId,
          plan: "free",
          status: "active",
          projectLimit: 1,
        });
      } catch {
        return NextResponse.json({
          userId,
          plan: "free",
          status: "active",
          projectLimit: 1,
        });
      }
    }

    return NextResponse.json(subscription);
  } catch (error: any) {
    console.error("Failed to fetch subscription:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}