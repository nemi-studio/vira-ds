import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import CounselFix from "@/models/CounselFix";
import { logAccess, extractIp } from "@/lib/accessLog";
import { FIX_STATES } from "@/lib/vira/lifecycle";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const status = req.nextUrl.searchParams.get("status");
  const query: Record<string, string> = { projectId };
  if (status) query.status = status;

  const fixes = await CounselFix.find(query).sort({ createdAt: -1 }).lean();
  return NextResponse.json({ fixes });
}

export async function POST(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const { fixes, batchId, auditHistoryId } = await req.json();
  if (!batchId || !Array.isArray(fixes) || fixes.length === 0) {
    return NextResponse.json({ error: "Missing fixes or batchId" }, { status: 400 });
  }

  await connectToDB();

  const existing = await CounselFix.findOne({ projectId, batchId });
  if (existing) return NextResponse.json({ error: "Already saved" }, { status: 409 });

  const docs = fixes.map((f: any) => ({
    projectId,
    batchId,
    auditHistoryId,
    tokenFound:           f.tokenFound ?? "",
    suggestedReplacement: f.suggestedReplacement ?? "",
    reason:               f.reason ?? "",
    category:             f.category ?? "Other",
    status:               "suggested",
  }));

  await CounselFix.insertMany(docs);
  logAccess({ userId, projectId, action: "counselfix.create", resource: batchId, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
  return NextResponse.json({ saved: docs.length });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const { batchId, status } = await req.json();
  if (!batchId || !status) {
    return NextResponse.json({ error: "Missing batchId or status" }, { status: 400 });
  }
  if (!(FIX_STATES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  await connectToDB();

  const result = await CounselFix.updateMany({ projectId, batchId }, { $set: { status } });
  return NextResponse.json({ updated: result.modifiedCount });
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const status = req.nextUrl.searchParams.get("status");
  if (status && !(FIX_STATES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  await connectToDB();

  const query: Record<string, string> = { projectId };
  if (status) query.status = status;

  const result = await CounselFix.deleteMany(query);
  logAccess({ userId, projectId, action: "counselfix.bulkDelete", resource: status ?? "all", status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
  return NextResponse.json({ deleted: result.deletedCount });
}
