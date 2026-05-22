import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { validateProjectAccess } from "@/lib/validateProject";
import { deleteFont } from "@/lib/fontStorage";

// DELETE /api/projects/[id]/fonts/[fontId]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; fontId: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId, fontId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  try {
    await deleteFont(fontId, userId);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to delete font";
    return NextResponse.json({ error: msg }, { status: 404 });
  }
}
