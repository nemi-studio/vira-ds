import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import AuditHistory from "@/models/AuditHistory";
import CounselFix from "@/models/CounselFix";
import SuggestedFix from "@/models/SuggestedFix";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import SyncMeta from "@/models/SyncMeta";
import ProjectInsight from "@/models/ProjectInsight";
import AccessLog from "@/models/AccessLog";
import AuditLog from "@/models/AuditLog";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const objectId = new mongoose.Types.ObjectId(projectId);

  const [auditResult, fixResult, suggestedFixResult, relationResult, syncResult, insightResult, accessResult, auditLogResult] =
    await Promise.all([
      AuditHistory.deleteMany({ projectId: objectId }),
      CounselFix.deleteMany({ projectId }),
      SuggestedFix.deleteMany({ projectId: objectId }),
      RelationshipSuggestion.deleteMany({ projectId: objectId }),
      SyncMeta.deleteMany({ projectId: objectId }),
      ProjectInsight.deleteMany({ projectId: objectId }),
      AccessLog.deleteMany({ projectId }),
      AuditLog.deleteMany({ userId, projectId: objectId }),
    ]);

  const deletedCount =
    auditResult.deletedCount +
    fixResult.deletedCount +
    suggestedFixResult.deletedCount +
    relationResult.deletedCount +
    syncResult.deletedCount +
    insightResult.deletedCount +
    accessResult.deletedCount +
    auditLogResult.deletedCount;

  return NextResponse.json({ deleted: true, deletedCount });
}
