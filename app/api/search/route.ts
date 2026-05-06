import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import AuditLog from "@/models/AuditLog";

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const type = searchParams.get("type") ?? "all";
    const projectId = searchParams.get("projectId") ?? "";

    if (!q) return NextResponse.json({ memories: [], audits: [] });

    await connectToDB();
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    const [memories, audits] = await Promise.all([
      type !== "audits"
        ? Rule.find({
            userId,
            ...(projectId ? { projectId } : {}),
            $or: [{ name: regex }, { value: regex }, { category: regex }],
          })
            .limit(8)
            .lean()
        : [],
      type !== "memory"
        ? AuditLog.find({
            userId,
            target: regex,
          })
            .sort({ timestamp: -1 })
            .limit(5)
            .lean()
        : [],
    ]);

    return NextResponse.json({ memories, audits });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
