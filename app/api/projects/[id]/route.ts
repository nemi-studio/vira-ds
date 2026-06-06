import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import UrlTarget from "@/models/UrlTarget";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();

    const { id } = await params;
    const { name, description, setAsDefault, monitoredUrl, scheduleEnabled, scheduleFrequency } = await request.json();

    const project = await Project.findOne({ _id: id, userId });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (name) project.name = name;
    if (description !== undefined) project.description = description;

    if (monitoredUrl !== undefined) {
      const incoming = monitoredUrl.trim();
      const current = (project.monitoredUrl || "").trim();

      if (incoming !== current) {
        if (incoming !== "") {
          try { new URL(incoming); } catch { return NextResponse.json({ error: "Invalid URL" }, { status: 400 }); }
          if (!incoming.startsWith("https://")) return NextResponse.json({ error: "URL must start with https://" }, { status: 400 });
        }
        project.monitoredUrl = incoming;

        // ── Transitional UrlTarget sync (removed in Phase C when
        // WatchDashboard writes directly to UrlTarget endpoints) ──
        if (incoming === "") {
          // URL cleared — soft-delete all active UrlTargets for this project
          await UrlTarget.updateMany(
            { projectId: id, removedAt: null },
            { $set: { removedAt: new Date() } }
          );
        } else {
          // Soft-delete other active UrlTargets that don't match the new URL
          await UrlTarget.updateMany(
            { projectId: id, url: { $ne: incoming }, removedAt: null },
            { $set: { removedAt: new Date() } }
          );
          // Find or create active UrlTarget for new URL
          const existing = await UrlTarget.findOne({
            projectId: id,
            url: incoming,
            removedAt: null,
          });
          if (!existing) {
            // Either first-time add OR re-add after removal — both create
            // a fresh UrlTarget per decision #1 (fresh history on re-add).
            // The partial unique index allows this because old soft-deleted
            // records have removedAt set.
            await UrlTarget.create({
              userId,
              projectId: id,
              url: incoming,
              addedAt: new Date(),
            });
          }
        }
      }
    }

    if (scheduleEnabled !== undefined) project.scheduleEnabled = scheduleEnabled;

    if (scheduleFrequency !== undefined) {
      if (!["daily", "weekly"].includes(scheduleFrequency)) return NextResponse.json({ error: "Invalid frequency" }, { status: 400 });
      project.scheduleFrequency = scheduleFrequency;
    }

    if (setAsDefault) {
      await Project.updateMany({ userId, _id: { $ne: id } }, { $set: { isDefault: false } });
      project.isDefault = true;
    }

    await project.save();

    return NextResponse.json(project);
  } catch (error: any) {
    console.error("Failed to update project:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}