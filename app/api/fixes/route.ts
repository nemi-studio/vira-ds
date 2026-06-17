import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import SuggestedFix from "@/models/SuggestedFix";
import Project from "@/models/Project";
import { FIX_STATES } from "@/lib/vira/lifecycle";

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  const status = searchParams.get("status");

  await connectToDB();

  // Verify project ownership if projectId supplied
  if (projectId) {
    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const query: Record<string, unknown> = { userId };
  if (projectId) query.projectId = projectId;
  if (status && (FIX_STATES as readonly string[]).includes(status)) query.status = status;

  const fixes = await SuggestedFix.find(query)
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return NextResponse.json({ fixes });
}

export async function DELETE(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  const status = searchParams.get("status");

  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });
  if (status && !(FIX_STATES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  await connectToDB();
  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const query: Record<string, unknown> = { userId, projectId };
  if (status) query.status = status;

  const result = await SuggestedFix.deleteMany(query);
  return NextResponse.json({ deleted: result.deletedCount });
}
