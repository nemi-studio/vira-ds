import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Organisation from "@/models/Organisation";
import Membership from "@/models/Membership";
import { getOrgMembership } from "@/lib/getOrgMembership";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ orgId: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { orgId } = await params;

    const membership = await getOrgMembership(userId, orgId);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await connectToDB();

    const [org, members] = await Promise.all([
      Organisation.findById(orgId).lean(),
      Membership.find({ orgId }).lean(),
    ]);

    if (!org) return NextResponse.json({ error: "Organisation not found" }, { status: 404 });

    return NextResponse.json({ org, members });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
