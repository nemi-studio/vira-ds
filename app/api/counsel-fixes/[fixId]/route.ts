import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import CounselFix from "@/models/CounselFix";
import Project from "@/models/Project";
import { logAccess, extractIp } from "@/lib/accessLog";
import { FIX_STATES } from "@/lib/vira/lifecycle";

type Params = { params: Promise<{ fixId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { fixId } = await params;

  let body: { status?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { status } = body;
  if (!status || !(FIX_STATES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  await connectToDB();

  const fix = await CounselFix.findById(fixId).lean() as any;
  if (!fix) {
    console.error("[counsel-fixes PATCH] not found:", fixId);
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const project = await Project.findOne({ _id: fix.projectId, userId }).lean();
  if (!project) {
    console.error("[counsel-fixes PATCH] forbidden — projectId:", fix.projectId, "userId:", userId);
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const updated = await CounselFix.findByIdAndUpdate(
    fixId,
    { $set: { status } },
    { new: true, runValidators: true }
  );
  if (!updated) {
    console.error("[counsel-fixes PATCH] findByIdAndUpdate returned null for:", fixId);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }

  logAccess({ userId, projectId: String(fix.projectId), action: "counselfix.update", resource: fixId, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
  return NextResponse.json({ ok: true, status: updated.status });
}
