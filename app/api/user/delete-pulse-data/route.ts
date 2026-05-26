import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import AuditHistory from "@/models/AuditHistory";
import AuditLog from "@/models/AuditLog";
import CounselFix from "@/models/CounselFix";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import SyncMeta from "@/models/SyncMeta";
import ProjectInsight from "@/models/ProjectInsight";
import Project from "@/models/Project";
import { logAuditEvent } from "@/lib/logAuditEvent";

export async function DELETE() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  try {
    // CounselFix has no userId field — resolve via the user's project IDs.
    const userProjects = await Project.find({ userId }, "_id").lean() as { _id: unknown }[];
    const projectIds = userProjects.map((p) => p._id);

    const [historyResult, logResult, counselResult, relationResult, syncResult, insightResult] =
      await Promise.all([
        AuditHistory.deleteMany({ userId }),
        AuditLog.deleteMany({ userId }),
        CounselFix.deleteMany({ projectId: { $in: projectIds } }),
        RelationshipSuggestion.deleteMany({ userId }),
        SyncMeta.deleteMany({ userId }),
        ProjectInsight.deleteMany({ userId }),
      ]);

    const deletedCount =
      historyResult.deletedCount +
      logResult.deletedCount +
      counselResult.deletedCount +
      relationResult.deletedCount +
      syncResult.deletedCount +
      insightResult.deletedCount;

    logAuditEvent(userId, "pulse_data.deleted", { deletedCount });
    return NextResponse.json({ deleted: true, deletedCount });
  } catch (e: any) {
    console.error("[delete-pulse-data]", e);
    return NextResponse.json({ error: e?.message ?? "Failed to delete pulse data" }, { status: 500 });
  }
}
