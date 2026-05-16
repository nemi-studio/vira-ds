import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { put } from "@vercel/blob";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Asset";
import crypto from "crypto";
import sharp from "sharp";
import { checkRateLimit, rateLimitExceeded } from "@/lib/rateLimit";
import { getUserTier, LIMITS } from "@/lib/getTier";

const FREE_STORAGE_LIMIT = 50 * 1024 * 1024;   // 50 MB
const PRO_STORAGE_LIMIT  = 200 * 1024 * 1024;  // 200 MB

function validateMagicBytes(buffer: Buffer, mimeType: string): boolean {
  switch (mimeType) {
    case "image/png":
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    case "image/jpeg":
    case "image/jpg":
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case "image/svg+xml": {
      const head = buffer.slice(0, 1000).toString("utf-8").toLowerCase();
      return head.includes("<svg") || head.includes("<?xml");
    }
    case "application/json": {
      const head = buffer.toString("utf-8", 0, 200).trimStart();
      return head.startsWith("{") || head.startsWith("[");
    }
    case "text/css":
      return true; // no reliable magic bytes for CSS
    default:
      return false;
  }
}

// Helper to generate file hash for drift detection
function generateHash(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Helper to extract dominant colors from image
async function extractColors(buffer: Buffer, mimeType: string): Promise<string[]> {
  try {
    if (!mimeType.startsWith("image/") || mimeType === "image/svg+xml") {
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
    if (!mimeType.startsWith("image/") || mimeType === "image/svg+xml") {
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

    // 20 uploads per hour per user regardless of tier
    const rl = checkRateLimit(`assets:${userId}`, LIMITS.assets.free);
    if (!rl.allowed) return rateLimitExceeded(rl.resetAt);

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const name = formData.get("name") as string;
    const category = formData.get("category") as string || "Other";
    const usageGuidelines = formData.get("usageGuidelines") as string || "";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Validate file type
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/svg+xml", "application/json", "text/css"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({
        error: "Invalid file type. Only PNG, JPG, SVG, JSON, and CSS are allowed."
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

    // Validate file signature (magic bytes) against declared MIME type
    if (!validateMagicBytes(buffer, file.type)) {
      return NextResponse.json({
        error: "File content does not match declared type.",
      }, { status: 400 });
    }

    // Check workspace storage quota before uploading
    await connectToDB();
    const tier = await getUserTier(userId);
    const storageLimit = tier === "free" ? FREE_STORAGE_LIMIT : PRO_STORAGE_LIMIT;
    const agg = await Asset.aggregate([
      { $match: { userId } },
      { $group: { _id: null, total: { $sum: "$fileSize" } } },
    ]);
    const usedBytes: number = agg[0]?.total ?? 0;
    if (usedBytes + file.size > storageLimit) {
      const limitMB = storageLimit / (1024 * 1024);
      return NextResponse.json(
        { error: `Storage limit reached (${limitMB} MB). Delete unused assets or upgrade your plan.` },
        { status: 413 }
      );
    }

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