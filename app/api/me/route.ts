import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import User from "@/models/User";
import Membership from "@/models/Membership";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectToDB();

    const [user, membership] = await Promise.all([
      User.findOne({ clerkId: userId }).lean() as any,
      Membership.findOne({ userId, status: "active" }).lean() as any,
    ]);

    return NextResponse.json({
      onboardingComplete: user?.onboardingComplete ?? false,
      orgId: membership?.orgId?.toString() ?? null,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { onboardingComplete } = await req.json();

    await connectToDB();

    const user = await User.findOneAndUpdate(
      { clerkId: userId },
      { $set: { onboardingComplete } },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json(user);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
