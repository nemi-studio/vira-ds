import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import User from "@/models/User";
import Organisation, { slugify } from "@/models/Organisation";
import Membership from "@/models/Membership";
import { logAuditEvent } from "@/lib/logAuditEvent";

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    const clerkUser = await currentUser();
    if (!userId || !clerkUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { name } = await req.json();
    if (!name?.trim()) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    await connectToDB();

    const email = clerkUser.emailAddresses[0]?.emailAddress ?? "";

    // Upsert User doc (creates if first time)
    await User.findOneAndUpdate(
      { clerkId: userId },
      { $setOnInsert: { clerkId: userId } },
      { upsert: true, new: true }
    );

    const org = await Organisation.create({
      name: name.trim(),
      slug: slugify(name.trim()),
      ownerId: userId,
    });

    const membership = await Membership.create({
      orgId: org._id,
      userId,
      email,
      role: "owner",
      status: "active",
    });

    logAuditEvent(userId, "org.created", { orgId: String(org._id) });

    return NextResponse.json({ org, membership }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
