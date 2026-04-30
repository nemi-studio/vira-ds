import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

// GET - List all rules for user
export async function GET(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    await connectToDB();
    const query: Record<string, unknown> = { userId };
    if (projectId) query.projectId = projectId;
    const rules = await Rule.find(query).lean();

    return NextResponse.json(rules);
  } catch (error: any) {
    console.error("Failed to fetch rules:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Remove rules by comma-separated ids
export async function DELETE(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const ids = searchParams.get("ids")?.split(",").filter(Boolean) ?? [];
    const projectId = searchParams.get("projectId");

    if (ids.length === 0) {
      return NextResponse.json({ error: "No ids provided" }, { status: 400 });
    }

    await connectToDB();
    const result = await Rule.deleteMany({ _id: { $in: ids }, userId, ...(projectId ? { projectId } : {}) });

    return NextResponse.json({ deleted: result.deletedCount });
  } catch (error: any) {
    console.error("Failed to delete rules:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create a single rule
export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    await connectToDB();

    const rule = await Rule.create({
      ...body,
      userId,
    });

    return NextResponse.json(rule);
  } catch (error: any) {
    console.error("Failed to create rule:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}