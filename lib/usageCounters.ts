import UsageCounter from "@/models/UsageCounter";

export function currentMonthKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function getMonthlyUsage(
  userId: string,
  month: string = currentMonthKey()
): Promise<{ sessionsCreated: number }> {
  const counter = await UsageCounter.findOne({ userId, month }).lean<{
    sessionsCreated?: number;
  }>();
  return { sessionsCreated: counter?.sessionsCreated ?? 0 };
}

export async function incrementMonthlySessionCount(
  userId: string,
  month: string = currentMonthKey()
): Promise<number> {
  const result = await UsageCounter.findOneAndUpdate(
    { userId, month },
    { $inc: { sessionsCreated: 1 } },
    { upsert: true, new: true }
  );
  return result.sessionsCreated;
}

/**
 * Returns true if user is in their signup calendar month.
 * Caller passes the Subscription.createdAt date.
 */
export function isFirstCalendarMonth(
  subscriptionCreatedAt: Date,
  now: Date = new Date()
): boolean {
  return currentMonthKey(subscriptionCreatedAt) === currentMonthKey(now);
}
