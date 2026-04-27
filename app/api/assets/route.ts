import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Asset from "@/models/Assets";

// GET - List all assets for user
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();
    const assets = await Asset.find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json(assets);
  } catch (error: any) {
    console.error("Failed to fetch assets:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Delete an asset
export async function DELETE(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const assetId = searchParams.get("id");

    if (!assetId) {
      return NextResponse.json({ error: "Asset ID required" }, { status: 400 });
    }

    await connectToDB();

    // Delete from database
    const result = await Asset.deleteOne({ _id: assetId, userId });

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    // TODO: Delete from Vercel Blob storage as well

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Failed to delete asset:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}