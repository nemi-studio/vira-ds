import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import BrandContext from "@/models/BrandContext";
import { logAuditEvent } from "@/lib/logAuditEvent";

const VALID_CATEGORIES = ["Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"];
type Params = { params: Promise<{ id: string }> };

async function verifyOwnership(userId: string, projectId: string) {
  return Project.findOne({ _id: projectId, userId });
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  await connectToDB();

  const project = await verifyOwnership(userId, id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const contexts = await BrandContext.find({ projectId: id, userId })
    .sort({ startDate: -1 })
    .lean();

  return NextResponse.json({ contexts });
}

export async function POST(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { name, description, startDate, endDate, tolerances } = body;

  if (!name?.trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
  if (!startDate || !endDate) return NextResponse.json({ error: "startDate and endDate are required" }, { status: 400 });

  const start = new Date(startDate);
  const end = new Date(endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
  }
  if (start >= end) {
    return NextResponse.json({ error: "startDate must be before endDate" }, { status: 400 });
  }

  if (tolerances && typeof tolerances === "object") {
    for (const [cat, val] of Object.entries(tolerances)) {
      if (!VALID_CATEGORIES.includes(cat)) {
        return NextResponse.json({ error: `Unknown category: ${cat}` }, { status: 400 });
      }
      if (val !== null && val !== undefined && (typeof val !== "number" || (val as number) < 0 || (val as number) > 100)) {
        return NextResponse.json({ error: `${cat} must be a number 0–100 or null` }, { status: 400 });
      }
    }
  }

  await connectToDB();

  const project = await verifyOwnership(userId, id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const context = await BrandContext.create({
    projectId: id,
    userId,
    name: name.trim(),
    description: description?.trim(),
    startDate: start,
    endDate: end,
    tolerances: tolerances ?? {},
  });

  logAuditEvent(userId, "context.created", { projectId: id, contextId: context._id.toString(), name });

  return NextResponse.json({ context }, { status: 201 });
}
