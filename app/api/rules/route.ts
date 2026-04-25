import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

// GET - List all rules for user
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();
    const rules = await Rule.find({ userId }).lean();

    return NextResponse.json(rules);
  } catch (error: any) {
    console.error("Failed to fetch rules:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create a single rule
export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    await connectToDB();

    const rule = await Rule.create({
      ...body,
      userId,
    });

    return NextResponse.json(rule);
  } catch (error: any) {
    console.error("Failed to create rule:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}