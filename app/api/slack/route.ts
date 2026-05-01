import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import SlackConnection from "@/models/SlackConnection";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();
  const connection = await SlackConnection.findOne({ userId });

  if (!connection) return NextResponse.json({ connected: false });
  return NextResponse.json({ connected: true, channelName: connection.channelName });
}

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { webhookUrl, channelName } = await req.json();

  if (!webhookUrl || typeof webhookUrl !== "string") {
    return NextResponse.json({ error: "webhookUrl is required" }, { status: 400 });
  }
  if (!webhookUrl.startsWith("https://hooks.slack.com/")) {
    return NextResponse.json({ error: "Invalid webhook URL — must start with https://hooks.slack.com/" }, { status: 400 });
  }

  await connectToDB();
  await SlackConnection.findOneAndUpdate(
    { userId },
    { userId, webhookUrl, channelName: channelName?.trim() ?? "" },
    { upsert: true, new: true }
  );

  return NextResponse.json({ success: true });
}

export async function DELETE() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();
  await SlackConnection.deleteOne({ userId });

  return NextResponse.json({ success: true });
}
