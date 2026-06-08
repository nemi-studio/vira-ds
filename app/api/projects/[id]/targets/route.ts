import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import UrlTarget from "@/models/UrlTarget";
import AuditHistory from "@/models/AuditHistory";
import { getUserPlan } from "@/lib/getUserPlan";
import { isOverLimit } from "@/lib/stripe-plans";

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
  const recentScanPairs = await Promise.all(
    targets.map(t =>
      AuditHistory.find({ urlId: t._id })
        .sort({ createdAt: -1 })
        .limit(2)
        .select("complianceScore totalViolations createdAt")
        .lean()
    )
  );

  const targetsWithScan = targets.map((t, i) => {
    const pair = recentScanPairs[i];
    const latestScan = pair[0] ?? null;
    let trend: "up" | "down" | "flat" | null = null;
    if (pair.length >= 2) {
      const diff = pair[0].complianceScore - pair[1].complianceScore;
      trend = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
    }
    return { ...t, latestScan, trend };
  });

  const { limits } = await getUserPlan(userId);

  return NextResponse.json({
    targets: targetsWithScan,
    monitoredUrlsLimit: limits.monitoredUrls,
    count: targets.length,
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  const { id: projectId } = await params;
  const body = await request.json();
  const url = typeof body?.url === "string" ? body.url.trim() : "";

  if (!url) return NextResponse.json({ error: "url is required" }, { status: 400 });
  if (!url.startsWith("https://")) {
    return NextResponse.json({ error: "URL must start with https://" }, { status: 400 });
  }
  try { new URL(url); } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  // Server-side tier cap enforcement
  const { limits } = await getUserPlan(userId);
  const currentCount = await UrlTarget.countDocuments({ projectId, userId, removedAt: null });
  if (isOverLimit(currentCount, limits.monitoredUrls)) {
    return NextResponse.json(
      { error: "URL cap reached for your plan", code: "URL_CAP_REACHED" },
      { status: 403 }
    );
  }

  // Reject duplicate active URL
  const existing = await UrlTarget.findOne({ projectId, url, removedAt: null });
  if (existing) {
    return NextResponse.json({ error: "This URL is already being monitored" }, { status: 409 });
  }

  const target = await UrlTarget.create({
    userId,
    projectId,
    url,
    label: "",
    addedAt: new Date(),
    removedAt: null,
  });

  return NextResponse.json({ target: JSON.parse(JSON.stringify(target)) }, { status: 201 });
}
