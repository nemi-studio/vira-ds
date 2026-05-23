import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Asset";
import { del } from "@vercel/blob";

// GET - List assets for current project
export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    if (!projectId) {
      return NextResponse.json({ error: "Project ID required" }, { status: 400 });
    }

    await connectToDB();

    const assets = await Asset.find({ userId, projectId }).sort({ createdAt: -1 });

    return NextResponse.json(assets);
  } catch (error: any) {
    console.error("Failed to fetch assets:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Delete multiple assets
export async function DELETE(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const ids = searchParams.get("ids")?.split(",") || [];
    const projectId = searchParams.get("projectId");

    if (!projectId) {
      return NextResponse.json({ error: "Project ID required" }, { status: 400 });
    }

    await connectToDB();

    const assets = await Asset.find({
      _id: { $in: ids },
      userId,
      projectId, // Security: only delete assets from current project
    });

    // Delete from Vercel Blob
    for (const asset of assets) {
      try {
        await del(asset.fileUrl);
      } catch (err) {
        console.error(`Failed to delete blob: ${asset.fileUrl}`, err);
      }
    }

    // Delete from database
    await Asset.deleteMany({
      _id: { $in: ids },
      userId,
      projectId,
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Failed to delete assets:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}