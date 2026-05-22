// BLOB_READ_WRITE_TOKEN must be set in the Vercel dashboard (Settings → Environment Variables).
// The @vercel/blob SDK reads it automatically from process.env.BLOB_READ_WRITE_TOKEN.
import { put, del } from "@vercel/blob";
import { connectToDB } from "./mongoose";
import FontAsset from "@/models/FontAsset";

export interface FontAssetRecord {
  _id: string;
  userId: string;
  projectId: string;
  family: string;
  weight: number;
  style: "normal" | "italic";
  format: "woff2" | "woff";
  blobUrl: string;
  fileName: string;
  uploadedAt: Date;
}

export async function uploadFont(params: {
  userId: string;
  projectId: string;
  buffer: Buffer;
  fileName: string;
  family: string;
  weight: number;
  style: "normal" | "italic";
  format: "woff2" | "woff";
}): Promise<FontAssetRecord> {
  const contentType = params.format === "woff2" ? "font/woff2" : "font/woff";
  const blobPath = `fonts/${params.userId}/${params.projectId}/${Date.now()}-${params.fileName}`;

  const blob = await put(blobPath, params.buffer, {
    access: "public",
    contentType,
  });

  await connectToDB();
  const doc = await FontAsset.create({
    userId: params.userId,
    projectId: params.projectId,
    family: params.family,
    weight: params.weight,
    style: params.style,
    format: params.format,
    blobUrl: blob.url,
    fileName: params.fileName,
  });

  return doc.toObject() as FontAssetRecord;
}

export async function deleteFont(fontId: string, userId: string): Promise<void> {
  await connectToDB();
  const doc = await FontAsset.findOne({ _id: fontId, userId });
  if (!doc) throw new Error("Font not found");
  await del(doc.blobUrl);
  await doc.deleteOne();
}

export async function getFontsByProject(
  projectId: string,
  userId: string
): Promise<FontAssetRecord[]> {
  await connectToDB();
  return FontAsset.find({ projectId, userId })
    .sort({ family: 1, weight: 1 })
    .lean() as Promise<FontAssetRecord[]>;
}
