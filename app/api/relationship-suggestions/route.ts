import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import { validateProjectAccess } from "@/lib/validateProject";

// GET /api/relationship-suggestions?projectId=
// Returns { count, syncId } for pending non-dismissed suggestions.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const projectId = req.nextUrl.searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const pending = await RelationshipSuggestion.find(
    { userId, projectId, status: "pending", bannerDismissed: false },
    { syncId: 1 }
  )
    .sort({ createdAt: -1 })
    .lean() as Array<{ syncId: string }>;

  const count = pending.length;
  const syncId = count > 0 ? pending[0].syncId : null;

  return NextResponse.json({ count, syncId });
}
