import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import AuditHistory from "@/models/AuditHistory";
import { logAuditEvent } from "@/lib/logAuditEvent";

export async function DELETE() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectToDB();

  try {
    const result = await AuditHistory.deleteMany({ userId });
    logAuditEvent(userId, "pulse_data.deleted", { deletedCount: result.deletedCount });
    return NextResponse.json({ deleted: true, deletedCount: result.deletedCount });
  } catch (e: any) {
    console.error("[delete-pulse-data]", e);
    return NextResponse.json({ error: e?.message ?? "Failed to delete pulse data" }, { status: 500 });
  }
}
