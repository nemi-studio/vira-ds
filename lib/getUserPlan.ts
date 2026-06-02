import { connectToDB } from "@/lib/mongoose";
import Subscription from "@/models/Subscription";
import { STRIPE_PLANS, type PlanLimits } from "@/lib/stripe-plans";

export type PlanTier = "free" | "pro" | "enterprise";

const ACTIVE_STATUSES = new Set(["active", "trialing"]);

/**
 * Resolves a user's current plan tier and full limit set.
 * Mirrors getTier's active-status check so cancelled subscriptions
 * fall back to free — consistent with rate-limit enforcement.
 * Falls back to free on any error so enforcement is never broken.
 */
export async function getUserPlan(userId: string): Promise<{
  tier: PlanTier;
  limits: PlanLimits;
}> {
  try {
    await connectToDB();
    const sub = await Subscription.findOne({ userId }).lean() as {
      plan?: string;
      status?: string;
    } | null;

    let tier: PlanTier = "free";
    if (sub && ACTIVE_STATUSES.has(sub.status ?? "")) {
      if (sub.plan === "enterprise") tier = "enterprise";
      else if (sub.plan === "pro") tier = "pro";
    }

    const limits = STRIPE_PLANS[tier] ?? STRIPE_PLANS.free;
    return { tier, limits };
  } catch {
    return { tier: "free", limits: STRIPE_PLANS.free };
  }
}
