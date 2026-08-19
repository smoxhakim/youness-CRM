/**
 * Minimal in-memory fixed-window rate limiter.
 *
 * Per ARCHITECTURE.md this is the MVP-scale choice ("Upstash Redis or in-memory
 * for MVP scale") to blunt credential stuffing on the login route. It is
 * per-process, so on serverless it limits per warm instance rather than
 * globally — acceptable for a single-business deployment, swap for Redis if
 * this ever runs at scale.
 *
 * Check and record are separate so callers can count only FAILED attempts. A
 * shop floor where one account signs in legitimately all day should never lock
 * itself out.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

function sweep(now: number) {
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) buckets.delete(key);
  }
}

export type RateLimitResult = { ok: boolean; retryAfterSec: number };

const ALLOWED: RateLimitResult = { ok: true, retryAfterSec: 0 };

/** Read-only: is this key currently over its limit? Does not count an attempt. */
export function checkRateLimit(key: string, limit: number): RateLimitResult {
  const bucket = buckets.get(key);
  if (!bucket) return ALLOWED;

  const now = Date.now();
  if (now >= bucket.resetAt) {
    buckets.delete(key);
    return ALLOWED;
  }

  if (bucket.count >= limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }

  return ALLOWED;
}

/** Counts one failed attempt against the key. */
export function recordFailure(key: string, windowMs: number): void {
  const now = Date.now();
  if (buckets.size > MAX_BUCKETS) sweep(now);

  const bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  bucket.count += 1;
}

/** Clears the counter after a successful sign-in. */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}
