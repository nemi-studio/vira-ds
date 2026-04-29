"use server";

import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import Asset from "@/models/Asset";
import AuditLog from "@/models/AuditLog";

export async function getDashboardStats(userId: string) {
  await connectToDB();

  const [totalRules, totalAssets, auditLogs] = await Promise.all([
    Rule.countDocuments({ userId }),
    Asset.countDocuments({ userId }),
    AuditLog.find({ userId }).sort({ timestamp: -1 }).limit(10).lean(),
  ]);

  const avgScore = auditLogs.length > 0
    ? Math.round(auditLogs.reduce((sum, log) => sum + log.score, 0) / auditLogs.length)
    : 0;

  return {
    totalRules,
    totalAssets,
    totalAudits: auditLogs.length,
    avgScore,
    recentAudits: auditLogs,
  };
}