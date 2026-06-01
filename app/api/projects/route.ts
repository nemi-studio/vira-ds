import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import Subscription from "@/models/Subscription";
import { sanitiseText } from "@/lib/sanitise";
import { seedDefaultBrandProfile } from "@/lib/seedBrandProfile";
import { deleteProjectChildren } from "@/lib/db/projectDeletion";
import { STRIPE_PLANS } from "@/lib/stripe-plans";

// GET - List user's projects
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();

    const projects = await Project.find({ userId }).sort({ isDefault: -1, createdAt: 1 });

    return NextResponse.json(projects);
  } catch (error: any) {
    console.error("Failed to fetch projects:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create new project
export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const name = sanitiseText(body.name, { maxLength: 100 });
    const description = sanitiseText(body.description, { maxLength: 500 });
    const { url, orgId } = body;

    if (!name) {
      return NextResponse.json({ error: "Project name required" }, { status: 400 });
    }

    // SOC 2 — URL validated before storage to prevent
    // malformed or non-https URLs entering the monitored URL field.
    if (url) {
      const trimmed = url.trim();
      let valid = trimmed.startsWith("https://");
      if (valid) {
        try { new URL(trimmed); } catch { valid = false; }
      }
      if (!valid) {
        return NextResponse.json(
          { error: "Invalid URL — must be a valid https:// address" },
          { status: 400 }
        );
      }
    }

    await connectToDB();

    // Check subscription limits.
    // Enforcement reads from STRIPE_PLANS (code-versioned), not from
    // subscription.projectLimit (DB-mutable). Matches the /api/chat-
    // sessions pattern: free has a numeric limit, paid plans are null
    // (unlimited).
    const subscription = await Subscription.findOne({ userId });
    const projectCount = await Project.countDocuments({ userId });

    const plan = subscription?.plan ?? "free";
    const limit = plan === "free" ? STRIPE_PLANS.free.projectLimit : null;

    if (limit !== null && projectCount >= limit) {
      return NextResponse.json({
        error: "Project limit reached",
        limit,
        upgrade: true,
      }, { status: 403 });
    }

    // Create project
    const project = await Project.create({
      userId,
      name,
      description,
      isDefault: projectCount === 0,
      ...(url ? { monitoredUrl: url.trim() } : {}),
      ...(orgId ? { orgId } : {}),
    });

    // Seed a neutral BrandPersonalityProfile so Layer C is ready to configure
    await seedDefaultBrandProfile(String(project._id), userId);

    return NextResponse.json(project);
  } catch (error: any) {
    console.error("Failed to create project:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Delete project
export async function DELETE(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("id");

    if (!projectId) {
      return NextResponse.json({ error: "Project ID required" }, { status: 400 });
    }

    await connectToDB();

    const project = await Project.findOne({ _id: projectId, userId });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (project.isDefault) {
      return NextResponse.json({ error: "Cannot delete default project" }, { status: 400 });
    }

    await deleteProjectChildren({ userId, projectId });
    await Project.deleteOne({ _id: projectId, userId });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Failed to delete project:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}