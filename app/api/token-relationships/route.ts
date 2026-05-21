import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import TokenRelationship from "@/models/TokenRelationship";
import { validateProjectAccess } from "@/lib/validateProject";
import { sanitiseText } from "@/lib/sanitise";

const VALID_TYPES = new Set(["works_well_with", "doesnt_work_with", "derived_from"]);

export async function GET(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (!projectId) return NextResponse.json({ error: "projectId required" }, { status: 400 });

    const deny = await validateProjectAccess(userId, projectId);
    if (deny) return deny;

    await connectToDB();
    const relationships = await TokenRelationship.find({ userId, projectId }).lean();
    return NextResponse.json(relationships);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("[token-relationships GET]", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const { projectId, sourceTokenId, targetTokenId, relationshipType } = body;

    if (!projectId || !sourceTokenId || !targetTokenId || !relationshipType) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const deny = await validateProjectAccess(userId, projectId);
    if (deny) return deny;

    const cleanType = sanitiseText(relationshipType, { maxLength: 50 });
    if (!VALID_TYPES.has(cleanType)) {
      return NextResponse.json({ error: "Invalid relationshipType" }, { status: 400 });
    }

    if (String(sourceTokenId) === String(targetTokenId)) {
      return NextResponse.json({ error: "Cannot relate a token to itself" }, { status: 400 });
    }

    await connectToDB();
    const rel = await TokenRelationship.create({
      userId,
      projectId,
      sourceTokenId,
      targetTokenId,
      relationshipType: cleanType,
    });
    return NextResponse.json(rel, { status: 201 });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("[token-relationships POST]", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
