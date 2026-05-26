import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { fetchAndAuditUrl } from "@/app/actions/audit";
import { connectToDB } from "@/lib/mongoose";
import AuditLog from "@/models/AuditLog";
import { validateProjectAccess } from "@/lib/validateProject";
import { checkRateLimit, rateLimitExceeded } from "@/lib/rateLimit";
import { getUserTier, LIMITS } from "@/lib/getTier";
import { logAccess, extractIp } from "@/lib/accessLog";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { projectId, url } = await req.json();

    if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    if (!url) return NextResponse.json({ error: "url is required" }, { status: 400 });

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

    const summary = await fetchAndAuditUrl(url, projectId, userId);

    logAccess({ userId, projectId, action: "scan.run", resource: url, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
    return NextResponse.json(summary);
  } catch (err: any) {
    console.error("[api/audit] error:", err.message);
    return NextResponse.json({ error: err.message || "Audit failed" }, { status: 500 });
  }
}
