import { NextResponse } from "next/server";

export async function POST() {
  await new Promise((r) => setTimeout(r, 5000));
  return NextResponse.json({ success: true, message: "test complete" });
}
