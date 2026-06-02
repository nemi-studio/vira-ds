import { connectToDB } from "@/lib/mongoose";
import AccessLog from "@/models/AccessLog";

export interface AccessLogParams {
  userId: string;
  projectId?: string;
  action: string;
  resource?: string;
  ipAddress?: string;
  userAgent?: string;
  status: "success" | "error" | "denied";
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}

/** Fire-and-forget — never throws, never blocks the calling request. */
export function logAccess(params: AccessLogParams): void {
  connectToDB()
    .then(() => AccessLog.create(params))
    .catch((err) => console.error("[accessLog] write failed:", params.action, err?.message));
}

/** Extract client IP from request headers. */
export function extractIp(headers: Headers): string | undefined {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headers.get("x-real-ip") ??
    undefined
  );
}
