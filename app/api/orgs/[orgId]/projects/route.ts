import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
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

    const projects = await Project.find({ orgId })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean();

    return NextResponse.json(projects);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
