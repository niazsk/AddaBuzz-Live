export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export class FixedWindowRateLimiter {
  private readonly hits = new Map<string, { count: number; resetAtMs: number }>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const existing = this.hits.get(key);
    if (!existing || nowMs >= existing.resetAtMs) {
      const resetAtMs = nowMs + this.windowMs;
      this.hits.set(key, { count: 1, resetAtMs });
      this.prune(nowMs);
      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - 1),
        resetAtMs,
      };
    }

    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAtMs: existing.resetAtMs,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.count),
      resetAtMs: existing.resetAtMs,
    };
  }

  private prune(nowMs: number): void {
    if (this.hits.size < 2000) return;
    for (const [k, v] of this.hits) {
      if (nowMs >= v.resetAtMs) this.hits.delete(k);
    }
  }
}

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self)',
};
