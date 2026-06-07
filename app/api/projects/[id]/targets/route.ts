import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import UrlTarget from "@/models/UrlTarget";
import AuditHistory from "@/models/AuditHistory";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  const { id: projectId } = await params;

  const targets = await UrlTarget.find({
    projectId,
    userId,
    removedAt: null,
  }).sort({ addedAt: 1 }).lean();

  // N+1 is fine for the 10-URL Pro cap. Optimize with $lookup aggregation if scale demands.
  const latestScans = await Promise.all(
    targets.map(t =>
      AuditHistory.findOne({ urlId: t._id })
        .sort({ createdAt: -1 })
        .select("complianceScore totalViolations createdAt")
        .lean()
    )
  );

  const targetsWithScan = targets.map((t, i) => ({
    ...t,
    latestScan: latestScans[i],
  }));

  return NextResponse.json({ targets: targetsWithScan });
}
