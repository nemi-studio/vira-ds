import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Membership from "@/models/Membership";
import { getOrgMembership } from "@/lib/getOrgMembership";
import { logAuditEvent } from "@/lib/logAuditEvent";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { orgId } = await params;

    const caller = await getOrgMembership(userId, orgId);
    if (!caller || (caller as any).role !== "owner") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { email, role } = await req.json();
    if (!email?.trim()) {
      return NextResponse.json({ error: "email is required" }, { status: 400 });
    }
    if (role !== "member") {
      return NextResponse.json({ error: "role must be 'member'" }, { status: 400 });
    }

    await connectToDB();

    const normalised = email.trim().toLowerCase();
    const existing = await Membership.findOne({ orgId, email: normalised });
    if (existing) {
      return NextResponse.json(
        { error: "This email already has a membership or pending invite" },
        { status: 409 }
      );
    }

    const invite = await Membership.create({
      orgId,
      userId: null,
      email: normalised,
      role,
      status: "invited",
    });

    console.log(`Invite email would be sent to: ${normalised}`);

    logAuditEvent(userId, "member.invited", { email: normalised, orgId });

    return NextResponse.json(invite, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
