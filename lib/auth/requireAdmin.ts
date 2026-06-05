import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

export type RequireAdminResult =
  | { ok: true; actorUserId: string; mode: "key" | "session" }
  | { ok: false; response: NextResponse };

export async function requireAdmin(
  req: NextRequest
): Promise<RequireAdminResult> {
  // Mode A: API key header (curl / scripts)
  const headerKey = req.headers.get("x-admin-key");
  const envKey = process.env.ADMIN_API_KEY;
  if (headerKey && envKey && headerKey === envKey) {
    return { ok: true, actorUserId: "admin:api-key", mode: "key" };
  }

  // Mode B: Clerk session + allowlist (future admin UI)
  const { userId } = await auth();
  if (userId) {
    const allowlist = (process.env.VIRA_ADMIN_USER_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowlist.includes(userId)) {
      return { ok: true, actorUserId: userId, mode: "session" };
    }
  }

  return {
    ok: false,
    response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
  };
}
