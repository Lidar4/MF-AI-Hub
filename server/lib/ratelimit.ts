/**
 * Fixed-window rate limiter held in memory.
 *
 * Kept in-process on purpose: it needs no external store, and the deployment
 * target is a single instance. A multi-instance deployment would need a shared
 * store (e.g. Redis); that trade-off is documented in SECURITY.md.
 */
import { HttpError } from './http.ts';

type Bucket = { count: number; resetAt: number };

export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private limit: number;
  private windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  /** Records a hit and throws 429 when the caller exceeds the window. */
  check(key: string): void {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return;
    }
    if (bucket.count >= this.limit) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      const err = new HttpError(429, `Too many requests. Try again in ${retryAfter}s.`, 'rate_limited');
      (err as HttpError & { retryAfter?: number }).retryAfter = retryAfter;
      throw err;
    }
    bucket.count += 1;
  }

  reset(): void { this.buckets.clear(); }

  /** Drops expired buckets so a long-running process does not grow unbounded. */
  sweep(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) if (bucket.resetAt <= now) this.buckets.delete(key);
  }
}

export function clientKey(req: { headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (raw) return raw.split(',')[0].trim();
  return req.socket?.remoteAddress ?? 'unknown';
}
