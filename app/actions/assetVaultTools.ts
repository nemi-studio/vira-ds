"use server";

import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Asset";

type AssetActionResult = {
  success: boolean;
  message: string;
  assets?: any[];
  asset?: any;
  count?: number;
};

// List assets in vault
export async function listVaultAssets(params: {
  category?: string;
}, projectId: string): Promise<AssetActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  if (!projectId) throw new Error("PROJECT_CONTEXT_MISSING");

  await connectToDB();

  const query: Record<string, any> = { userId, projectId };

  if (params.category) {
    query.category = params.category;
  }

  const assets = await Asset.find(query)
    .select("name category fileUrl dominantColors usageGuidelines")
    .limit(20)
    .lean();

  return {
    success: true,
    message: `Found ${assets.length} asset${assets.length !== 1 ? 's' : ''}`,
    assets: assets.map(a => ({
      name: a.name,
      category: a.category,
      colors: a.dominantColors,
      guidelines: a.usageGuidelines,
    })),
    count: assets.length,
  };
}

// Get asset details by name
export async function getAssetByName(params: {
  name: string;
}, projectId: string): Promise<AssetActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  if (!projectId) throw new Error("PROJECT_CONTEXT_MISSING");

  await connectToDB();

  const asset = await Asset.findOne({ userId, projectId, name: params.name }).lean();

  if (!asset) {
    throw new Error(`Asset "${params.name}" not found in vault`);
  }

  return {
    success: true,
    message: `Found ${params.name}`,
    asset: {
      name: asset.name,
      category: asset.category,
      colors: asset.dominantColors,
      guidelines: asset.usageGuidelines,
      size: `${asset.width}x${asset.height}`,
    },
  };
}