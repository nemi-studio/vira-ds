import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { GET as cronGET } from "@/app/api/cron/relationships/route";

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  const adminIds = process.env.VIRA_ADMIN_USER_IDS;
  const allowed = adminIds
    ? adminIds.split(",").map((id) => id.trim()).includes(userId ?? "")
    : false;
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const isDev = process.env.NODE_ENV !== "production";
  const secret = process.env.CRON_SECRET ?? "";
  const paramSecret = req.nextUrl.searchParams.get("secret");

  if (!isDev && (!secret || paramSecret !== secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Forward to the real cron handler with the Authorization header it expects.
  const cronUrl = new URL("/api/cron/relationships", req.url);
  const cronReq = new NextRequest(cronUrl, {
    headers: { authorization: `Bearer ${secret}` },
  });

  return cronGET(cronReq);
}
