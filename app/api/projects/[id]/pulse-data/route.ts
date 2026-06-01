import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import { deleteProjectChildren } from "@/lib/db/projectDeletion";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const { deletedCount } = await deleteProjectChildren({ userId, projectId });

  return NextResponse.json({ deleted: true, deletedCount });
}
