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
    const { name, description, setAsDefault } = await request.json();

    const project = await Project.findOne({ _id: id, userId });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (name) project.name = name;
    if (description !== undefined) project.description = description;
    
    if (setAsDefault) {
      // Remove default from all other projects
      await Project.updateMany(
        { userId, _id: { $ne: id } },
        { $set: { isDefault: false } }
      );
      project.isDefault = true;
    }

    await project.save();

    return NextResponse.json(project);
  } catch (error: any) {
    console.error("Failed to update project:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}