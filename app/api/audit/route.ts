import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { fetchAndAuditUrl } from "@/app/actions/audit";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { projectId, url } = await req.json();

    if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    if (!url) return NextResponse.json({ error: "url is required" }, { status: 400 });

    const summary = await fetchAndAuditUrl(url, projectId, userId);

    return NextResponse.json(summary);
  } catch (err: any) {
    console.error("[api/audit] error:", err.message);
    return NextResponse.json({ error: err.message || "Audit failed" }, { status: 500 });
  }
}
