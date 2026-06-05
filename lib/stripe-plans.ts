// Plan limits and pricing constants. Safe to import from client or
// server code — contains no secrets. The Stripe SDK client (which
// requires STRIPE_SECRET_KEY) lives in lib/stripe.ts, which is
// server-only.

export interface PlanLimits {
  projectLimit: number | null;
  sessionsPerMonth: number | null;
  sessionsFirstMonth: number | null;
  messageLimitPerSession: number | null;
  contextMessageLimit: number | null;
  suggestionsPerSync: number | null;
  monitoredUrls: number | null;
  auditHistoryDays: number | null;
  dailySyncs: number | null;
  // Pricing fields kept for Stripe checkout compatibility
  price?: number;
  priceId?: string;
}

export const STRIPE_PLANS: Record<"free" | "pro" | "enterprise", PlanLimits> = {
  free: {
    projectLimit: 1,
    sessionsPerMonth: 5,
    sessionsFirstMonth: 10,
    messageLimitPerSession: 15,
    contextMessageLimit: 10,
    suggestionsPerSync: 30,
    monitoredUrls: 1,
    auditHistoryDays: 7,
    dailySyncs: null,
    price: 0,
  },
  pro: {
    projectLimit: null,
    sessionsPerMonth: null,
    sessionsFirstMonth: null,
    messageLimitPerSession: 50,
    contextMessageLimit: 20,
    suggestionsPerSync: 300,
    monitoredUrls: 10,
    auditHistoryDays: 365,
    dailySyncs: 5,
    price: 29,
    priceId: process.env.STRIPE_PRO_PRICE_ID,
  },
  enterprise: {
    projectLimit: null,
    sessionsPerMonth: null,
    sessionsFirstMonth: null,
    messageLimitPerSession: null,
    contextMessageLimit: null,
    suggestionsPerSync: null,
    monitoredUrls: null,
    auditHistoryDays: null,
    dailySyncs: null,
  },
} as const;

/** Returns true when the given value meets or exceeds the plan limit. null limit = unlimited. */
export function isOverLimit(value: number, limit: number | null): boolean {
  if (limit === null) return false;
  return value >= limit;
}

/** Returns tokens remaining before the limit, or null if the plan is unlimited. */
export function getRemainingForPlan(value: number, limit: number | null): number | null {
  if (limit === null) return null;
  return Math.max(0, limit - value);
}
