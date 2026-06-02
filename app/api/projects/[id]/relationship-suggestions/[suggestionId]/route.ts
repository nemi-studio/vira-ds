import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import TokenRelationship from "@/models/TokenRelationship";
import { logAccess, extractIp } from "@/lib/accessLog";

// PATCH /api/projects/[id]/relationship-suggestions/[suggestionId]
// Body: { action: "accept" | "dismiss" | "save_later" }
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; suggestionId: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId, suggestionId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const body = await req.json().catch(() => ({})) as { action?: string };
  const action = body.action;

  if (action !== "accept" && action !== "dismiss" && action !== "save_later") {
    return NextResponse.json(
      { error: "action must be 'accept', 'dismiss', or 'save_later'" },
      { status: 400 }
    );
  }

  try {
    await connectToDB();

    const suggestion = await RelationshipSuggestion.findOne({
      _id: new mongoose.Types.ObjectId(suggestionId),
      userId,
      projectId,
    });

    if (!suggestion) {
      return NextResponse.json({ error: "Suggestion not found" }, { status: 404 });
    }

    let acceptedRel: { _id: string; sourceTokenId: string; targetTokenId: string; relationshipType: string } | null = null;

    if (action === "accept") {
      const rel = await TokenRelationship.findOneAndUpdate(
        {
          userId,
          projectId: new mongoose.Types.ObjectId(projectId),
          sourceTokenId: suggestion.sourceTokenId,
          targetTokenId: suggestion.targetTokenId,
        },
        {
          $setOnInsert: {
            userId,
            projectId: new mongoose.Types.ObjectId(projectId),
            sourceTokenId: suggestion.sourceTokenId,
            targetTokenId: suggestion.targetTokenId,
            relationshipType: suggestion.relationshipType,
          },
        },
        { upsert: true, new: true }
      );
      if (rel) {
        acceptedRel = {
          _id: rel._id.toString(),
          sourceTokenId: rel.sourceTokenId.toString(),
          targetTokenId: rel.targetTokenId.toString(),
          relationshipType: rel.relationshipType,
        };
      }
      suggestion.status = "accepted";
    } else if (action === "save_later") {
      suggestion.status = "saved";
    } else {
      suggestion.status = "dismissed";
    }

    await suggestion.save();

    const logAction = action === "accept" ? "relationship.accept" : action === "dismiss" ? "relationship.dismiss" : "relationship.save_later";
    logAccess({ userId, projectId, action: logAction, resource: suggestionId, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });

    return NextResponse.json({
      ok: true,
      suggestion: {
        _id: suggestion._id.toString(),
        status: suggestion.status,
      },
      ...(acceptedRel ? { relationship: acceptedRel } : {}),
    });
  } catch (err) {
    console.error(`[relationship-suggestions PATCH] projectId=${projectId} suggestionId=${suggestionId} action=${action}`, err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
