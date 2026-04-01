import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import Rule from "@/models/Rule";
import mongoose from "mongoose";

export async function GET() {
  await clientPromise;
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  const rules = await Rule.find({});
  
  // Return the rules as a clean JSON object
  return NextResponse.json(rules);
}