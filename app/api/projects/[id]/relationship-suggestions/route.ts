import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import SyncMeta from "@/models/SyncMeta";
import Rule from "@/models/Rule";

interface SuggestionDoc {
  _id: mongoose.Types.ObjectId;
  sourceTokenId: mongoose.Types.ObjectId;
  targetTokenId: mongoose.Types.ObjectId;
  relationshipType: string;
  confidence: string;
  rationale: string;
  accessibilityNote?: string;
  styleNote?: string;
  syncId: string;
  status: string;
  createdAt: Date;
}

// GET /api/projects/[id]/relationship-suggestions
// Returns suggestions with token names resolved.
// Optional ?status= query param filters by status (defaults to "pending").
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const statusParam = req.nextUrl.searchParams.get("status") ?? "pending";

  await connectToDB();

  const suggestions = await RelationshipSuggestion.find(
    { userId, projectId, status: statusParam },
    {
      sourceTokenId: 1,
      targetTokenId: 1,
      relationshipType: 1,
      confidence: 1,
      rationale: 1,
      accessibilityNote: 1,
      styleNote: 1,
      syncId: 1,
      status: 1,
      createdAt: 1,
    }
  )
    .sort({ createdAt: -1 })
    .lean() as SuggestionDoc[];

  if (suggestions.length === 0) {
    return NextResponse.json({ total: 0, syncId: null, byType: {}, suggestions: [] });
  }

  // Resolve token names in one query.
  const tokenIds = [
    ...new Set(
      suggestions.flatMap((s) => [
        s.sourceTokenId.toString(),
        s.targetTokenId.toString(),
      ])
    ),
  ];

  const rules = await Rule.find(
    { _id: { $in: tokenIds.map((id) => new mongoose.Types.ObjectId(id)) } },
    { _id: 1, name: 1, category: 1, value: 1, properties: 1 }
  ).lean() as Array<{
    _id: mongoose.Types.ObjectId;
    name: string;
    category: string;
    value: string;
    properties?: Array<{ key: string; value: string }>;
  }>;

  const ruleMap = new Map(rules.map((r) => [r._id.toString(), r]));

  const enriched = suggestions.map((s) => ({
    _id: s._id.toString(),
    relationshipType: s.relationshipType,
    confidence: s.confidence,
    rationale: s.rationale,
    accessibilityNote: s.accessibilityNote,
    styleNote: s.styleNote,
    syncId: s.syncId,
    sourceToken: ruleMap.get(s.sourceTokenId.toString()) ?? null,
    targetToken: ruleMap.get(s.targetTokenId.toString()) ?? null,
  }));

  const byType: Record<string, number> = {};
  for (const s of enriched) {
    byType[s.relationshipType] = (byType[s.relationshipType] ?? 0) + 1;
  }

  const currentSyncId = suggestions[0].syncId;

  let bannerDismissed = false;
  if (statusParam === "pending") {
    const syncMeta = await SyncMeta.findOne(
      { syncId: currentSyncId, userId },
      { bannerDismissedAt: 1 }
    ).lean() as { bannerDismissedAt?: Date } | null;
    bannerDismissed = !!syncMeta?.bannerDismissedAt;
  }

  return NextResponse.json({
    total: enriched.length,
    syncId: currentSyncId,
    bannerDismissed,
    byType,
    suggestions: enriched,
  });
}

// PATCH /api/projects/[id]/relationship-suggestions
// Body: { action: "dismissBanner", syncId: string }
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const body = await req.json().catch(() => ({})) as { action?: string; syncId?: string };

  if (body.action !== "dismissBanner" || !body.syncId) {
    return NextResponse.json(
      { error: "action must be 'dismissBanner' with syncId" },
      { status: 400 }
    );
  }

  await connectToDB();

  await SyncMeta.updateOne(
    {
      syncId: body.syncId,
      userId,
      projectId: new mongoose.Types.ObjectId(projectId),
    },
    { $set: { bannerDismissedAt: new Date() } }
  );

  return NextResponse.json({ ok: true });
}
