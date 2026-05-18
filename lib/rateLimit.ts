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

// ── Slack image submission limits ────────────────────────────────────────────
// These constants are consumed by the Slack integration handler.
// Keys: slack_user_{slackUserId}  /  slack_workspace_{teamId}

export const SLACK_IMAGE_LIMITS = {
  perUserPerHour: 10,
  perWorkspacePerHour: 50,
  // User-facing message when either limit is hit
  exceededMessage:
    "You've sent a lot of assets to check — please wait a few minutes before trying again.",
} as const;

export interface SlackRateLimitResult {
  allowed: boolean;
  message?: string;
}

/**
 * Check both the per-user and per-workspace Slack image limits.
 * Call this at the start of every Slack image submission handler.
 */
export function checkSlackImageLimit(
  slackUserId: string,
  teamId: string
): SlackRateLimitResult {
  const userRl = checkRateLimit(
    `slack_user_${slackUserId}`,
    SLACK_IMAGE_LIMITS.perUserPerHour
  );
  if (!userRl.allowed) {
    return { allowed: false, message: SLACK_IMAGE_LIMITS.exceededMessage };
  }

  const workspaceRl = checkRateLimit(
    `slack_workspace_${teamId}`,
    SLACK_IMAGE_LIMITS.perWorkspacePerHour
  );
  if (!workspaceRl.allowed) {
    return { allowed: false, message: SLACK_IMAGE_LIMITS.exceededMessage };
  }

  return { allowed: true };
}
