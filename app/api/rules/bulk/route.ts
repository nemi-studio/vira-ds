import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { rules } = await req.json();

    await connectToDB();

    // Add userId to each rule
    const rulesWithUserId = rules.map((rule: any) => ({
      ...rule,
      userId,
    }));

    await Rule.insertMany(rulesWithUserId);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Bulk import error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}