import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";
import { encrypt } from "@/lib/crypto";

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { figmaPat } = await req.json();
    if (!figmaPat || typeof figmaPat !== "string") {
      return NextResponse.json({ error: "figmaPat is required" }, { status: 400 });
    }
    if (!figmaPat.startsWith("figd_")) {
      return NextResponse.json({ error: "Invalid PAT — must start with figd_" }, { status: 400 });
    }

    await connectToDB();

    const result = await FigmaConnection.findOneAndUpdate(
      { userId },
      { $set: { figmaPat: encrypt(figmaPat) } },
      { upsert: true, new: true }
    );
    console.log("[pat] saved PAT preview:", figmaPat.slice(0, 10), "for userId:", userId, "doc id:", result?._id);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Failed to save PAT:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectToDB();

    await FigmaConnection.updateOne({ userId }, { $set: { figmaPat: null } });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Failed to remove PAT:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
