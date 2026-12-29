/** Sliding-window limiter held in memory. Per server instance, so a courtesy limit rather than a hard quota. */
export function createRateLimiter({ limit, windowMs, now }: { limit: number; windowMs: number; now: () => number }) {
  const hits = new Map<string, number[]>();

  return (key: string): { allowed: boolean; retryAfterSeconds: number } => {
    const cutoff = now() - windowMs;
    if (hits.size > 5_000) {
      for (const [k, times] of hits) if (times[times.length - 1] <= cutoff) hits.delete(k);
    }
    const recent = (hits.get(key) ?? []).filter((t) => t > cutoff);
    const allowed = recent.length < limit;
    if (allowed) recent.push(now());
    hits.set(key, recent);
    return { allowed, retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((recent[0] - cutoff) / 1000)) };
  };
}
