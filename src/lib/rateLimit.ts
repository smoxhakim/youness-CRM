/**
 * Minimal in-memory fixed-window rate limiter.
 *
 * Per ARCHITECTURE.md this is the MVP-scale choice ("Upstash Redis or in-memory
 * for MVP scale") to blunt credential stuffing on the login route. It is
 * per-process, so on serverless it limits per warm instance rather than
 * globally — acceptable for a single-business deployment, swap for Redis if
 * this ever runs at scale.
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

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();

  // Bound memory growth: expired keys are only cleaned opportunistically.
  if (buckets.size > MAX_BUCKETS) sweep(now);

  const bucket = buckets.get(key);

  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSec: 0 };
  }

  bucket.count += 1;

  if (bucket.count > limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }

  return { ok: true, retryAfterSec: 0 };
}
