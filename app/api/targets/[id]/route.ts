import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import UrlTarget from "@/models/UrlTarget";
import AuditHistory from "@/models/AuditHistory";

const RECENT_SCANS_LIMIT = 50;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  const { id } = await params;
  const target = await UrlTarget.findOne({ _id: id, userId }).lean();

  if (!target) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const recentScans = await AuditHistory.find({ urlId: id })
    .sort({ createdAt: -1 })
    .limit(RECENT_SCANS_LIMIT)
    .select("complianceScore totalViolations createdAt")
    .lean();

  return NextResponse.json({ target, recentScans });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  const { id } = await params;

  const result = await UrlTarget.findOneAndUpdate(
    { _id: id, userId, removedAt: null },
    { $set: { removedAt: new Date() } },
    { new: true }
  );

  if (!result) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
