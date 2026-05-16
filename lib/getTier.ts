import { connectToDB } from "@/lib/mongoose";
import Subscription from "@/models/Subscription";

export type Tier = "free" | "pro" | "enterprise";

const ACTIVE_STATUSES = new Set(["active", "trialing"]);

/**
 * Returns the billing tier for a user.
 * Falls back to "free" on any error so rate-limit logic is never broken by
 * a subscription lookup failure.
 */
export async function getUserTier(userId: string): Promise<Tier> {
  try {
    await connectToDB();
    const sub = (await Subscription.findOne({ userId }).lean()) as {
      plan?: string;
      status?: string;
    } | null;

    if (!sub || !ACTIVE_STATUSES.has(sub.status ?? "")) return "free";
    if (sub.plan === "enterprise") return "enterprise";
    if (sub.plan === "pro") return "pro";
    return "free";
  } catch {
    return "free";
  }
}

/** Per-hour request limits keyed by tier. */
export const LIMITS = {
  counsel: { free: 20, pro: 60, enterprise: 60 },
  audit:   { free: 10, pro: 30, enterprise: 30 },
  assets:  { free: 20, pro: 20, enterprise: 20 }, // workspace-level, tier-agnostic
} as const;
