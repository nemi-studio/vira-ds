import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import SyncMeta from "@/models/SyncMeta";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const meta = await SyncMeta.findOne({ projectId }).sort({ createdAt: -1 }).lean() as {
    inferenceStatus: string;
    tokenCount: number;
    createdAt: Date;
  } | null;

  if (!meta) return NextResponse.json({ inferenceStatus: null });

  return NextResponse.json({
    inferenceStatus: meta.inferenceStatus,
    tokenCount: meta.tokenCount,
    createdAt: meta.createdAt,
  });
}
