// GDPR Article 17 / SOC 2 — Right to erasure endpoint.
// Deletes all user data from MongoDB. Clerk account
// deletion must be handled separately by the user.

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import AuditHistory from "@/models/AuditHistory";
import AuditLog from "@/models/AuditLog";
import ProjectInsight from "@/models/ProjectInsight";
import Rule from "@/models/Rule";
import ViraApiKey from "@/models/ViraApiKey";
import Membership from "@/models/Membership";
import Organisation from "@/models/Organisation";
import Project from "@/models/Project";
import User from "@/models/User";
import { logAuditEvent } from "@/lib/logAuditEvent";

export async function DELETE() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  const summary: Record<string, number> = {};
  const errors: string[] = [];

  async function del(
    label: string,
    fn: () => Promise<{ deletedCount?: number }>
  ) {
    try {
      const result = await fn();
      summary[label] = result.deletedCount ?? 0;
    } catch (e: any) {
      console.error(`delete-data: failed on ${label}:`, e);
      errors.push(`${label}: ${e?.message ?? "unknown error"}`);
    }
  }

  await del("auditHistory", () => AuditHistory.deleteMany({ userId }));
  await del("auditLog", () => AuditLog.deleteMany({ userId }));
  await del("projectInsight", () => ProjectInsight.deleteMany({ userId }));
  await del("rule", () => Rule.deleteMany({ userId }));
  await del("viraApiKey", () => ViraApiKey.deleteMany({ userId }));
  await del("membership", () => Membership.deleteMany({ userId }));
  await del("organisation", () => Organisation.deleteMany({ ownerId: userId }));
  await del("project", () => Project.deleteMany({ userId }));
  await del("user", () => User.deleteOne({ clerkId: userId }));

  logAuditEvent(userId, "data.deleted", { summary });

  return NextResponse.json({
    deleted: true,
    summary,
    ...(errors.length > 0 ? { errors } : {}),
  });
}
