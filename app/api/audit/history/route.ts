import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import AuditHistory from "@/models/AuditHistory";
import { validateProjectAccess } from "@/lib/validateProject";

export async function DELETE(req: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();
  const result = await AuditHistory.deleteMany({ userId, projectId });
  return NextResponse.json({ deleted: result.deletedCount });
}
