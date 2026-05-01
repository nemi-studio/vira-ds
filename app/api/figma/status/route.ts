import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();

    const connection = await FigmaConnection.findOne({ userId }).lean();

    if (!connection) {
      return NextResponse.json({ connected: false });
    }

    return NextResponse.json({
      connected: true,
      email: connection.figmaEmail,
      lastSynced: connection.lastSyncedAt,
      fileKeys: connection.selectedFileKeys || [],
      hasPat: !!connection.figmaPat,
    });
  } catch (error: any) {
    console.error("Failed to check Figma status:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}