import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import ProjectTolerance from "@/models/ProjectTolerance";
import { logAuditEvent } from "@/lib/logAuditEvent";

const DEFAULT_CATEGORIES = {
  Colors: 0, Typography: 0, Size: 5, Spacing: 10, Radius: 10, Motion: 20, Other: 0,
};
const VALID_CATEGORIES = Object.keys(DEFAULT_CATEGORIES);

type Params = { params: Promise<{ id: string }> };

async function verifyOwnership(userId: string, projectId: string) {
  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) return null;
  return project;
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  await connectToDB();

  const project = await verifyOwnership(userId, id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const doc = await ProjectTolerance.findOne({ projectId: id }).lean();
  const categories = doc
    ? { ...DEFAULT_CATEGORIES, ...(doc as any).categories }
    : DEFAULT_CATEGORIES;

  return NextResponse.json({ categories });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { categories } = await req.json();

  if (!categories || typeof categories !== "object") {
    return NextResponse.json({ error: "categories object is required" }, { status: 400 });
  }

  // Validate all supplied values are 0–100 and belong to known categories
  for (const [cat, val] of Object.entries(categories)) {
    if (!VALID_CATEGORIES.includes(cat)) {
      return NextResponse.json({ error: `Unknown category: ${cat}` }, { status: 400 });
    }
    if (typeof val !== "number" || val < 0 || val > 100) {
      return NextResponse.json({ error: `${cat} must be a number 0–100` }, { status: 400 });
    }
  }

  await connectToDB();

  const project = await verifyOwnership(userId, id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const updateFields = Object.fromEntries(
    Object.entries(categories).map(([cat, val]) => [`categories.${cat}`, val])
  );

  const doc = await ProjectTolerance.findOneAndUpdate(
    { projectId: id },
    { $set: { ...updateFields, userId, updatedAt: new Date() } },
    { upsert: true, new: true }
  );

  logAuditEvent(userId, "tolerance.updated", { projectId: id, categories });

  return NextResponse.json({ categories: doc.categories });
}
