import { connectToDB } from "@/lib/mongoose";
import AuditEvent from "@/models/AuditEvent";

export async function logAuditEvent(
  userId: string,
  action: string,
  metadata?: Record<string, unknown>
) {
  try {
    await connectToDB();
    await AuditEvent.create({ userId, action, metadata });
  } catch {
    // Audit logging must never block the main flow
    console.error("Failed to write audit event:", action);
  }
}
