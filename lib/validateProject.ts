import { NextResponse } from "next/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";

/**
 * Confirms that `projectId` is owned by `userId` before any DB work runs.
 * Returns a 403 NextResponse if access is denied, null if access is granted.
 *
 * Usage:
 *   const deny = await validateProjectAccess(userId, projectId);
 *   if (deny) return deny;
 */
export async function validateProjectAccess(
  userId: string,
  projectId: string
): Promise<NextResponse | null> {
  await connectToDB();
  const project = await Project.findOne({ _id: projectId, userId }).lean();
  if (!project) {
    return NextResponse.json(
      { error: "Forbidden: project not found or access denied" },
      { status: 403 }
    );
  }
  return null;
}
