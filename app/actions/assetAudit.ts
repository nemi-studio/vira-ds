"use server";

import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Asset";
import crypto from "crypto";

// Check if an asset has drifted (hash changed)
export async function checkAssetDrift(assetId: string, currentHash: string) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await connectToDB();

  const asset = await Asset.findOne({ _id: assetId, userId });
  if (!asset) throw new Error("Asset not found");

  const hasDrifted = asset.fileHash !== currentHash;

  return {
    hasDrifted,
    originalHash: asset.fileHash,
    currentHash,
    assetName: asset.name,
  };
}

// Find assets by color (for brand compliance)
export async function findAssetsByColor(hexColor: string) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await connectToDB();

  const assets = await Asset.find({
    userId,
    dominantColors: { $in: [hexColor] }
  }).lean();

  return assets;
}

// Get all assets for audit reference
export async function getAssetsForAudit() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await connectToDB();

  const assets = await Asset.find({ userId })
    .select("name category fileUrl dominantColors usageGuidelines")
    .lean();

  return assets;
}

// Scan code for asset references
export async function scanCodeForAssets(code: string) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await connectToDB();

  const assets = await Asset.find({ userId });
  const foundAssets: any[] = [];

  // Check if code contains references to any asset URLs or names
  assets.forEach(asset => {
    const assetNamePattern = new RegExp(asset.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    
    if (assetNamePattern.test(code)) {
      foundAssets.push({
        assetId: asset._id,
        name: asset.name,
        category: asset.category,
        usageGuidelines: asset.usageGuidelines,
        occurrences: (code.match(assetNamePattern) || []).length,
      });
    }
  });

  return {
    foundAssets,
    totalReferences: foundAssets.reduce((sum, a) => sum + a.occurrences, 0),
  };
}