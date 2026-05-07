import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";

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
      if (monitoredUrl !== "") {
        try { new URL(monitoredUrl); } catch { return NextResponse.json({ error: "Invalid URL" }, { status: 400 }); }
        if (!monitoredUrl.startsWith("https://")) return NextResponse.json({ error: "URL must start with https://" }, { status: 400 });
      }
      project.monitoredUrl = monitoredUrl;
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