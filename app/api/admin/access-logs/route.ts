import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import AccessLog from "@/models/AccessLog";
import Membership from "@/models/Membership";

// Platform-level admin override — comma-separated Clerk userIds in the env.
const ADMIN_IDS = new Set(
  (process.env.VIRA_ADMIN_USER_IDS ?? "").split(",").filter(Boolean)
);

async function isAuthorised(userId: string): Promise<boolean> {
  if (ADMIN_IDS.has(userId)) return true;
  // Org owner role qualifies to view their own logs via this endpoint.
  const membership = await Membership.findOne({ userId, role: "owner", status: "active" }).lean();
  return !!membership;
}

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  if (!(await isAuthorised(userId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);

  // Non-admins can only query their own logs.
  const isPlatformAdmin = ADMIN_IDS.has(userId);
  const targetUserId = isPlatformAdmin
    ? (searchParams.get("userId") ?? userId)
    : userId;

  const projectId = searchParams.get("projectId");
  const action    = searchParams.get("action");
  const from      = searchParams.get("from");
  const to        = searchParams.get("to");
  const page      = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit     = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") ?? "50", 10)));

  const filter: Record<string, unknown> = { userId: targetUserId };
  if (projectId) filter.projectId = projectId;
  if (action)    filter.action    = action;
  if (from || to) {
    const range: Record<string, Date> = {};
    if (from) range.$gte = new Date(from);
    if (to)   range.$lte = new Date(to);
    filter.timestamp = range;
  }

  const [logs, total] = await Promise.all([
    AccessLog.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AccessLog.countDocuments(filter),
  ]);

  return NextResponse.json({
    logs,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}
