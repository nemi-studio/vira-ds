import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";

export async function POST() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();

    await FigmaConnection.deleteOne({ userId });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Failed to disconnect Figma:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}