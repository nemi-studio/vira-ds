import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { put } from "@vercel/blob";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Asset";
import crypto from "crypto";
import sharp from "sharp";

// Helper to generate file hash for drift detection
function generateHash(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Helper to extract dominant colors from image
async function extractColors(buffer: Buffer, mimeType: string): Promise<string[]> {
  try {
    // Skip SVG (it's XML-based, not pixel-based)
    if (mimeType === "image/svg+xml") {
      return [];
    }

    const { dominant } = await sharp(buffer)
      .resize(100, 100, { fit: "inside" }) // Reduce size for faster processing
      .stats();

    // Convert RGB to hex
    const toHex = (r: number, g: number, b: number) => 
      '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');

    return [toHex(dominant.r, dominant.g, dominant.b)];
  } catch (err) {
    console.error("Color extraction failed:", err);
    return [];
  }
}

// Helper to extract image metadata
async function getImageMetadata(buffer: Buffer, mimeType: string): Promise<{ width?: number; height?: number }> {
  try {
    // Skip SVG
    if (mimeType === "image/svg+xml") {
      return {};
    }

    const metadata = await sharp(buffer).metadata();
    return {
      width: metadata.width,
      height: metadata.height,
    };
  } catch (err) {
    console.error("Metadata extraction failed:", err);
    return {};
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const name = formData.get("name") as string;
    const category = formData.get("category") as string || "Other";
    const usageGuidelines = formData.get("usageGuidelines") as string || "";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Validate file type (images only)
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/svg+xml", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ 
        error: "Invalid file type. Only PNG, JPG, SVG, and WebP are allowed." 
      }, { status: 400 });
    }

    // Validate file size (10MB max)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return NextResponse.json({ 
        error: "File too large. Maximum size is 10MB." 
      }, { status: 400 });
    }

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Generate hash for drift detection
    const fileHash = generateHash(buffer);

    // Upload to Vercel Blob
    const blob = await put(`assets/${userId}/${Date.now()}-${file.name}`, buffer, {
      access: "private",
      contentType: file.type,
    });

    // Get image metadata
    const metadata = await getImageMetadata(buffer, file.type);

    // Extract dominant colors
    const dominantColors = await extractColors(buffer, file.type);

    // Save to database
    await connectToDB();

    const asset = await Asset.create({
      userId,
      name: name || file.name,
      category,
      fileUrl: blob.url,
      fileHash,
      fileSize: file.size,
      mimeType: file.type,
      width: metadata.width,
      height: metadata.height,
      dominantColors,
      usageGuidelines,
      tags: [],
    });

    return NextResponse.json({
      success: true,
      asset: {
        id: asset._id,
        name: asset.name,
        category: asset.category,
        fileUrl: asset.fileUrl,
        fileSize: asset.fileSize,
        mimeType: asset.mimeType,
        dominantColors: asset.dominantColors,
      }
    });

  } catch (error: any) {
    console.error("Upload error:", error);
    return NextResponse.json({ 
      error: error.message || "Failed to upload asset" 
    }, { status: 500 });
  }
}