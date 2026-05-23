import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { put } from "@vercel/blob";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Asset";
import crypto from "crypto";
import sharp from "sharp";
import { checkRateLimit, rateLimitExceeded } from "@/lib/rateLimit";
import { getUserTier, LIMITS } from "@/lib/getTier";
import { auditImage } from "@/lib/imageAudit";

const FREE_STORAGE_LIMIT = 50 * 1024 * 1024;   // 50 MB
const PRO_STORAGE_LIMIT  = 200 * 1024 * 1024;  // 200 MB

// Maximum dimension (width or height) accepted for brand asset images
const MAX_IMAGE_DIMENSION = 8000;
// Maximum estimated uncompressed size — decompression bomb guard (50 MB)
const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
// Bytes per pixel (RGBA)
const BYTES_PER_PIXEL = 4;

const RASTER_TYPES = new Set(["image/png", "image/jpeg", "image/jpg"]);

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

function generateHash(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

async function extractColors(buffer: Buffer, mimeType: string): Promise<string[]> {
  try {
    if (!mimeType.startsWith("image/") || mimeType === "image/svg+xml") return [];
    const { dominant } = await sharp(buffer).resize(100, 100, { fit: "inside" }).stats();
    const toHex = (r: number, g: number, b: number) =>
      "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
    return [toHex(dominant.r, dominant.g, dominant.b)];
  } catch (err) {
    console.error("Color extraction failed:", err);
    return [];
  }
}

async function getImageMetadata(
  buffer: Buffer,
  mimeType: string
): Promise<{ width?: number; height?: number }> {
  try {
    if (!mimeType.startsWith("image/") || mimeType === "image/svg+xml") return {};
    const metadata = await sharp(buffer).metadata();
    return { width: metadata.width, height: metadata.height };
  } catch (err) {
    console.error("Metadata extraction failed:", err);
    return {};
  }
}

/**
 * Strip EXIF and other metadata from raster images by re-encoding through sharp.
 * Sharp strips metadata by default when no `.withMetadata()` call is made.
 * For non-raster types, returns the original buffer unchanged.
 */
async function stripExif(buffer: Buffer, mimeType: string): Promise<Buffer> {
  try {
    if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
      return await sharp(buffer).jpeg().toBuffer();
    }
    if (mimeType === "image/png") {
      return await sharp(buffer).png().toBuffer();
    }
  } catch (err) {
    console.error("[upload] EXIF stripping failed — using original buffer:", err);
  }
  return buffer;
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
    const category = (formData.get("category") as string) || "Other";
    const usageGuidelines = (formData.get("usageGuidelines") as string) || "";
    const projectId = (formData.get("projectId") as string) || "";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (file.type === "image/svg+xml") {
      return NextResponse.json(
        { error: "SVG uploads are not currently supported." },
        { status: 400 }
      );
    }

    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/svg+xml",
      "application/json",
      "text/css",
    ];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only PNG, JPG, SVG, JSON, and CSS are allowed." },
        { status: 400 }
      );
    }

    const maxSize = 10 * 1024 * 1024; // 10 MB
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: "File too large. Maximum size is 10MB." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    // Declare as Buffer<ArrayBufferLike> so re-assignment after EXIF stripping (which returns the
    // broader type from sharp) remains compatible.
    let buffer: Buffer<ArrayBufferLike> = Buffer.from(bytes);

    if (!validateMagicBytes(buffer, file.type)) {
      return NextResponse.json(
        { error: "File content does not match declared type." },
        { status: 400 }
      );
    }

    // ── Image-specific hardening ──────────────────────────────────────────────
    if (RASTER_TYPES.has(file.type)) {
      const metadata = await sharp(buffer).metadata();
      const { width = 0, height = 0 } = metadata;

      // 1. Dimension guard
      if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
        return NextResponse.json(
          {
            error: `Image dimensions are too large. Please resize to under ${MAX_IMAGE_DIMENSION}px on each side.`,
          },
          { status: 400 }
        );
      }

      // 2. Decompression bomb guard — reject if uncompressed estimate exceeds 50 MB
      const estimatedUncompressed = width * height * BYTES_PER_PIXEL;
      if (estimatedUncompressed > MAX_UNCOMPRESSED_BYTES) {
        return NextResponse.json(
          {
            error: "Image dimensions are too large. Please resize to under 8000px on each side.",
          },
          { status: 400 }
        );
      }

      // 3. EXIF stripping — re-encode through sharp (strips all metadata by default)
      buffer = await stripExif(buffer, file.type);
    }

    // Check workspace storage quota
    await connectToDB();
    const tier = await getUserTier(userId);
    const storageLimit = tier === "free" ? FREE_STORAGE_LIMIT : PRO_STORAGE_LIMIT;
    const agg = await Asset.aggregate([
      { $match: { userId } },
      { $group: { _id: null, total: { $sum: "$fileSize" } } },
    ]);
    const usedBytes: number = agg[0]?.total ?? 0;
    if (usedBytes + buffer.length > storageLimit) {
      const limitMB = storageLimit / (1024 * 1024);
      return NextResponse.json(
        {
          error: `Storage limit reached (${limitMB} MB). Delete unused assets or upgrade your plan.`,
        },
        { status: 413 }
      );
    }

    // ── Content moderation + brand audit (before Blob put) ───────────────────
    // Run for raster images with a project so a blocked image is never stored.
    let complianceResult: object | undefined;
    if (projectId && RASTER_TYPES.has(file.type)) {
      try {
        const base64 = buffer.toString("base64");
        const auditResult = await auditImage({
          imageData: base64,
          mimeType: file.type,
          projectId,
          userId,
          source: "upload",
        });
        if (auditResult.blocked) {
          return NextResponse.json(
            { error: auditResult.blockReason ?? "This image couldn't be processed." },
            { status: 422 }
          );
        }
        complianceResult = auditResult;
      } catch (err) {
        console.error("[upload] image audit failed:", err);
      }
    }

    // ── Upload stripped buffer to Vercel Blob ─────────────────────────────────
    const fileHash = generateHash(buffer);
    const blob = await put(`assets/${userId}/${Date.now()}-${file.name}`, buffer, {
      access: "private",
      contentType: file.type,
    });

    const metadata = await getImageMetadata(buffer, file.type);
    const dominantColors = await extractColors(buffer, file.type);

    const asset = await Asset.create({
      userId,
      ...(projectId ? { projectId } : {}),
      name: name || file.name,
      category,
      fileUrl: blob.url,
      fileHash,
      fileSize: buffer.length,
      mimeType: file.type,
      width: metadata.width,
      height: metadata.height,
      dominantColors,
      usageGuidelines,
      tags: [],
      ...(complianceResult ? { complianceResult } : {}),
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
        complianceResult: asset.complianceResult,
      },
    });
  } catch (error: any) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload asset" },
      { status: 500 }
    );
  }
}
