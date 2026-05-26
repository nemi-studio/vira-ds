import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { randomBytes } from "crypto";
import { connectToDB } from "@/lib/mongoose";
import ViraApiKey from "@/models/ViraApiKey";
import { logAuditEvent } from "@/lib/logAuditEvent";
import { logAccess, extractIp } from "@/lib/accessLog";
import { hashApiKey, migrateApiKeys } from "@/lib/hashApiKey";
import { validateProjectAccess } from "@/lib/validateProject";

// Run the plaintext → hash migration once per process cold-start.
void migrateApiKeys();

// GET — list keys for current user (name + 12-char preview only, never the full key)
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectToDB();
    const keys = await ViraApiKey.find({ userId }).sort({ createdAt: -1 }).lean() as any[];

    return NextResponse.json(
      keys.map((k) => ({
        _id: String(k._id),
        name: k.name,
        projectId: k.projectId,
        keyPreview: (k.keyPreview || k.key.substring(0, 12)) + "…",
        lastUsedAt: k.lastUsedAt ?? null,
        createdAt: k.createdAt,
      }))
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST — generate a new key
export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { name, projectId } = await req.json();
    if (!name?.trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
    if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });

    await connectToDB();

    const deny = await validateProjectAccess(userId, projectId);
    if (deny) return deny;

    // Generate a cryptographically secure key — 32 random bytes gives 256 bits of entropy.
    const plaintextKey = `vira_${randomBytes(32).toString("hex")}`;
    const keyPreview   = plaintextKey.substring(0, 12);
    const keyHash      = hashApiKey(plaintextKey);

    const record = await ViraApiKey.create({
      userId,
      key: keyHash,
      keyPreview,
      projectId,
      name: name.trim(),
    });

    logAuditEvent(userId, "key.generated", { projectId });
    logAccess({ userId, projectId, action: "apikey.create", resource: String(record._id), status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });

    return NextResponse.json({
      _id: String(record._id),
      name: record.name,
      projectId: record.projectId,
      key: plaintextKey,
      keyPreview: keyPreview + "…",
      warning: "Store this key securely — it will not be shown again.",
      createdAt: record.createdAt,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// DELETE — revoke a key by id
export async function DELETE(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    await connectToDB();
    const result = await ViraApiKey.deleteOne({ _id: id, userId });

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Key not found" }, { status: 404 });
    }

    logAuditEvent(userId, "key.revoked", { keyId: id });
    logAccess({ userId, action: "apikey.delete", resource: id, status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
