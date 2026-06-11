import mongoose from "mongoose";
import AuditHistory from "@/models/AuditHistory";
import UrlTarget from "@/models/UrlTarget";
import SuggestedFix from "@/models/SuggestedFix";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import SyncMeta from "@/models/SyncMeta";
import ProjectInsight from "@/models/ProjectInsight";
import AuditLog from "@/models/AuditLog";
import ChatSession from "@/models/ChatSession";
import CounselFix from "@/models/CounselFix";
import AccessLog from "@/models/AccessLog";

export async function deleteProjectChildren({
  userId,
  projectId,
}: {
  userId: string;
  projectId: string | mongoose.Types.ObjectId;
}) {
  // CounselFix and AccessLog historically stored projectId as a plain string;
  // all other models use ObjectId. Match both forms to ensure complete deletion.
  const objectId =
    typeof projectId === "string"
      ? new mongoose.Types.ObjectId(projectId)
      : projectId;
  const stringId = String(objectId);

  const results = await Promise.all([
    AuditHistory.deleteMany({ projectId: objectId }),
    UrlTarget.deleteMany({ projectId: objectId }),
    SuggestedFix.deleteMany({ projectId: objectId }),
    RelationshipSuggestion.deleteMany({ projectId: objectId }),
    SyncMeta.deleteMany({ projectId: objectId }),
    ProjectInsight.deleteMany({ projectId: objectId }),
    AuditLog.deleteMany({ userId, projectId: objectId }),
    ChatSession.deleteMany({ userId, projectId: objectId }),
    CounselFix.deleteMany({ projectId: { $in: [objectId, stringId] } }),
    AccessLog.deleteMany({ projectId: { $in: [objectId, stringId] } }),
  ]);

  const deletedCount = results.reduce((sum, r) => sum + (r?.deletedCount ?? 0), 0);
  return { deletedCount, results };
}
