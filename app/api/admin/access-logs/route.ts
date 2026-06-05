import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { connectToDB } from "@/lib/mongoose";
import AccessLog from "@/models/AccessLog";
import Membership from "@/models/Membership";

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  const admin = await requireAdmin(req);
  if (!admin.ok) {
    const membership = await Membership.findOne({ userId, role: "owner", status: "active" }).lean();
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);

  // Non-admins can only query their own logs.
  const isPlatformAdmin = admin.ok;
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
