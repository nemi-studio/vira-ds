/**
 * In-memory sliding-window rate limiter.
 *
 * NOTE: This store is per-process. On Vercel Fluid Compute, a single warm
 * instance handles many requests, so this is effective in practice. For
 * hard distributed enforcement across cold-start instances, replace with
 * Upstash Redis (@upstash/ratelimit + UPSTASH_REDIS_REST_URL).
 */

interface Entry {
  count: number;
  resetAt: number; // Unix ms
}

const store = new Map<string, Entry>();

// Prune expired entries every 60 s to bound memory growth
if (typeof globalThis !== "undefined" && typeof (globalThis as any).setInterval === "function") {
  (globalThis as any).setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) store.delete(key);
    }
  }, 60_000);
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number; // Unix ms — use for Retry-After header
}

/**
 * @param key     Unique identifier for this limit bucket (e.g. `counsel:${userId}`)
 * @param limit   Maximum requests allowed in the window
 * @param windowMs Window size in milliseconds (default: 1 hour)
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs = 3_600_000
): RateLimitResult {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, resetAt: now + windowMs };
  }

  if (entry.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count, resetAt: entry.resetAt };
}

/** Build the standard 429 response with a Retry-After header. */
export function rateLimitExceeded(resetAt: number) {
  const retryAfterSeconds = Math.ceil((resetAt - Date.now()) / 1000);
  return new Response(
    JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retryAfterSeconds),
        "X-RateLimit-Reset": String(Math.ceil(resetAt / 1000)),
      },
    }
  );
}
