import { NextResponse } from "next/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

export async function GET() {
  try {
    await connectToDB();
    const rules = await Rule.find({}).sort({ category: 1 });
    return NextResponse.json(rules);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}