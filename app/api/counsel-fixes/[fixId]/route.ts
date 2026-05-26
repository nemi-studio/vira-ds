import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import CounselFix from "@/models/CounselFix";
import Project from "@/models/Project";
import { logAccess, extractIp } from "@/lib/accessLog";

type Params = { params: Promise<{ fixId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { fixId } = await params;
  const { status } = await req.json();

  const VALID = ["pending", "applied", "dismissed"];
  if (!VALID.includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  await connectToDB();

  const fix = await CounselFix.findById(fixId);
  if (!fix) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const project = await Project.findOne({ _id: fix.projectId, userId });
  if (!project) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  fix.status = status;
  await fix.save();

  logAccess({ userId, projectId: String(fix.projectId), action: "counselfix.update", resource: fixId, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
  return NextResponse.json({ ok: true });
}
