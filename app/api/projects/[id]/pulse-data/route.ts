import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import AuditHistory from "@/models/AuditHistory";
import CounselFix from "@/models/CounselFix";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import SyncMeta from "@/models/SyncMeta";
import ProjectInsight from "@/models/ProjectInsight";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const objectId = new mongoose.Types.ObjectId(projectId);

  await Promise.all([
    AuditHistory.deleteMany({ projectId: objectId }),
    CounselFix.deleteMany({ projectId }),
    RelationshipSuggestion.deleteMany({ projectId: objectId }),
    SyncMeta.updateMany(
      { projectId: objectId },
      { $set: { inferenceStatus: "pending" }, $unset: { bannerDismissedAt: 1 } }
    ),
    ProjectInsight.deleteMany({ projectId: objectId }),
  ]);

  return NextResponse.json({ deleted: true });
}
