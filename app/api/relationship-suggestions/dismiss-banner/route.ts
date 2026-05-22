import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import { validateProjectAccess } from "@/lib/validateProject";

// PATCH /api/relationship-suggestions/dismiss-banner
// Marks the banner as dismissed for all suggestions sharing a syncId.
export async function PATCH(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { projectId, syncId } = body as { projectId?: string; syncId?: string };

  if (!projectId || !syncId) {
    return NextResponse.json({ error: "projectId and syncId are required" }, { status: 400 });
  }

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  await RelationshipSuggestion.updateMany(
    { userId, projectId, syncId },
    { $set: { bannerDismissed: true } }
  );

  return NextResponse.json({ ok: true });
}
