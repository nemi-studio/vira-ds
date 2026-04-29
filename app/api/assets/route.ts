import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Asset";
import { put, del } from "@vercel/blob";
import sharp from "sharp";
import crypto from "crypto";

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

// POST - Upload new asset
export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File;
    const projectId = formData.get("projectId") as string;
    const category = formData.get("category") as string;
    const name = formData.get("name") as string;
    const usageGuidelines = formData.get("usageGuidelines") as string;
    const tags = formData.get("tags") as string;

    if (!projectId) {
      return NextResponse.json({ error: "Project ID required" }, { status: 400 });
    }

    if (!file) {
      return NextResponse.json({ error: "File required" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileHash = crypto.createHash("sha256").update(buffer).digest("hex");

    // Upload to Vercel Blob
    const blob = await put(`${userId}/${Date.now()}-${file.name}`, buffer, {
      access: "public",
    });

    // Extract dominant colors if image
    let dominantColors: string[] | undefined;
    let width: number | undefined;
    let height: number | undefined;

    if (file.type.startsWith("image/")) {
      const image = sharp(buffer);
      const metadata = await image.metadata();
      width = metadata.width;
      height = metadata.height;

      const { dominant } = await image.stats();
      const rgbToHex = (r: number, g: number, b: number) =>
        `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
      dominantColors = [rgbToHex(dominant.r, dominant.g, dominant.b)];
    }

    await connectToDB();

    const asset = await Asset.create({
      userId,
      projectId,
      name: name || file.name,
      category: category || "Other",
      fileUrl: blob.url,
      fileHash,
      fileSize: buffer.length,
      mimeType: file.type,
      width,
      height,
      dominantColors,
      usageGuidelines,
      tags: tags ? tags.split(",").map((t) => t.trim()) : [],
    });

    return NextResponse.json(asset);
  } catch (error: any) {
    console.error("Failed to upload asset:", error);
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