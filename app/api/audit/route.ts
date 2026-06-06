import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { fetchAndAuditUrl } from "@/app/actions/audit";
import { connectToDB } from "@/lib/mongoose";
import AuditLog from "@/models/AuditLog";
import UrlTarget from "@/models/UrlTarget";
import { validateProjectAccess } from "@/lib/validateProject";
import { checkRateLimit, rateLimitExceeded } from "@/lib/rateLimit";
import { getUserTier, LIMITS } from "@/lib/getTier";
import { logAccess, extractIp } from "@/lib/accessLog";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const { projectId, urlId: bodyUrlId, url: bodyUrl } = body;

    if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    if (!bodyUrlId && !bodyUrl) {
      return NextResponse.json({ error: "urlId or url is required" }, { status: 400 });
    }

    // Verify the project belongs to this user before running an audit against it
    const deny = await validateProjectAccess(userId, projectId);
    if (deny) return deny;

    // Tier-aware rate limiting
    const tier = await getUserTier(userId);
    const limit = LIMITS.audit[tier];
    const rl = checkRateLimit(`audit:${userId}`, limit);
    if (!rl.allowed) return rateLimitExceeded(rl.resetAt);

    await connectToDB();
    const recent = await AuditLog.findOne({ userId, timestamp: { $gte: new Date(Date.now() - 60_000) } });
    if (recent) return NextResponse.json({ error: "Audit just ran — please wait before triggering another." }, { status: 429 });

    // Resolve UrlTarget — by ID if provided, else find-or-create-active
    let urlTarget;
    if (bodyUrlId) {
      urlTarget = await UrlTarget.findOne({
        _id: bodyUrlId,
        userId,
        projectId,
        removedAt: null,
      });
      if (!urlTarget) {
        return NextResponse.json({ error: "Invalid urlId" }, { status: 400 });
      }
    } else {
      const trimmedUrl = bodyUrl.trim();
      urlTarget = await UrlTarget.findOne({
        projectId,
        url: trimmedUrl,
        removedAt: null,
      });
      if (!urlTarget) {
        urlTarget = await UrlTarget.create({
          userId,
          projectId,
          url: trimmedUrl,
          addedAt: new Date(),
        });
      }
    }

    const summary = await fetchAndAuditUrl(
      urlTarget.url,
      projectId,
      userId,
      urlTarget._id.toString()
    );

    await UrlTarget.updateOne(
      { _id: urlTarget._id },
      { $set: { lastScannedAt: new Date() } }
    );

    logAccess({ userId, projectId, action: "scan.run", resource: urlTarget.url, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
    return NextResponse.json(summary);
  } catch (err: any) {
    console.error("[api/audit] error:", err.message);
    return NextResponse.json({ error: err.message || "Audit failed" }, { status: 500 });
  }
}
