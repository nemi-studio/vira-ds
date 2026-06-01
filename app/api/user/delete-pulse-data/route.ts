import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import { deleteProjectChildren } from "@/lib/db/projectDeletion";
import { logAuditEvent } from "@/lib/logAuditEvent";

export async function DELETE() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  try {
    const projects = await Project.find({ userId }).select("_id");

    const results = await Promise.all(
      projects.map((p) => deleteProjectChildren({ userId, projectId: p._id }))
    );

    const deletedCount = results.reduce((sum, r) => sum + r.deletedCount, 0);

    logAuditEvent(userId, "pulse_data.deleted", { deletedCount });
    return NextResponse.json({ deleted: true, deletedCount });
  } catch (e: any) {
    console.error("[delete-pulse-data]", e);
    return NextResponse.json({ error: e?.message ?? "Failed to delete pulse data" }, { status: 500 });
  }
}
