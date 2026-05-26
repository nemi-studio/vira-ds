import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import { sanitiseText } from "@/lib/sanitise";
import { logAccess, extractIp } from "@/lib/accessLog";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();
  if (body.name !== undefined) body.name = sanitiseText(body.name, { maxLength: 200 });
  if (body.value !== undefined) body.value = sanitiseText(body.value, { maxLength: 500 });
  await connectToDB();
  const rule = await Rule.findOneAndUpdate(
    { _id: id, userId },
    { $set: body },
    { new: true }
  ).lean() as any;
  if (!rule) return NextResponse.json({ error: "Not found" }, { status: 404 });
  logAccess({ userId, projectId: rule.projectId?.toString(), action: "token.update", resource: id, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
  return NextResponse.json(rule);
}
