import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import BrandContext from "@/models/BrandContext";
import { logAuditEvent } from "@/lib/logAuditEvent";

const VALID_CATEGORIES = ["Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"];
type Params = { params: Promise<{ id: string; contextId: string }> };

async function verifyOwnership(userId: string, projectId: string) {
  return Project.findOne({ _id: projectId, userId });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, contextId } = await params;
  const body = await req.json();

  // Validate tolerances if provided
  if (body.tolerances && typeof body.tolerances === "object") {
    for (const [cat, val] of Object.entries(body.tolerances)) {
      if (!VALID_CATEGORIES.includes(cat)) {
        return NextResponse.json({ error: `Unknown category: ${cat}` }, { status: 400 });
      }
      if (val !== null && val !== undefined && (typeof val !== "number" || (val as number) < 0 || (val as number) > 100)) {
        return NextResponse.json({ error: `${cat} must be a number 0–100 or null` }, { status: 400 });
      }
    }
  }

  // Validate dates if provided
  if (body.startDate && body.endDate) {
    const start = new Date(body.startDate);
    const end = new Date(body.endDate);
    if (start >= end) {
      return NextResponse.json({ error: "startDate must be before endDate" }, { status: 400 });
    }
  }

  await connectToDB();

  const project = await verifyOwnership(userId, id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const allowedFields = ["name", "description", "startDate", "endDate", "tolerances", "active"];
  const update: Record<string, unknown> = {};
  for (const field of allowedFields) {
    if (body[field] !== undefined) update[field] = body[field];
  }

  const context = await BrandContext.findOneAndUpdate(
    { _id: contextId, projectId: id, userId },
    { $set: update },
    { new: true }
  );

  if (!context) return NextResponse.json({ error: "Context not found" }, { status: 404 });

  return NextResponse.json({ context });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, contextId } = await params;
  await connectToDB();

  const project = await verifyOwnership(userId, id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const context = await BrandContext.findOneAndDelete({ _id: contextId, projectId: id, userId });
  if (!context) return NextResponse.json({ error: "Context not found" }, { status: 404 });

  logAuditEvent(userId, "context.deleted", { projectId: id, contextId, name: context.name });

  return NextResponse.json({ success: true });
}
