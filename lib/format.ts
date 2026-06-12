export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${date} · ${time}`;
}

export function formatRelativeTime(date: Date | string | number): string {
  const d = date instanceof Date ? date : new Date(date);
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(diff / 86_400_000);
  if (days < 30) return `${days}d ago`;
  return formatTimestamp(d.toISOString());
}

export function scoreColor(score: number): string {
  if (score >= 80) return "var(--primary-500)";
  if (score >= 60) return "var(--confidence-medium)";
  return "var(--relationship-negative)";
}

export function formatScore(score: number): { display: string; color: string } {
  return { display: `${score}%`, color: scoreColor(score) };
}

export function formatCount(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export const DATE_BUCKETS = ["Today", "Yesterday", "Last 7 days", "Last 30 days", "Older"] as const;
export type DateBucket = (typeof DATE_BUCKETS)[number];

export function formatDateBucket(date: Date | string | number): DateBucket {
  const d = date instanceof Date ? date : new Date(date);
  const now = new Date();

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart.getTime() - 86_400_000);
  const sevenDaysAgoStart = new Date(todayStart.getTime() - 6 * 86_400_000);
  const thirtyDaysAgoStart = new Date(todayStart.getTime() - 29 * 86_400_000);

  if (d >= todayStart) return "Today";
  if (d >= yesterdayStart) return "Yesterday";
  if (d >= sevenDaysAgoStart) return "Last 7 days";
  if (d >= thirtyDaysAgoStart) return "Last 30 days";
  return "Older";
}

export function dateBucketOrder(a: string, b: string): number {
  return DATE_BUCKETS.indexOf(a as DateBucket) - DATE_BUCKETS.indexOf(b as DateBucket);
}
