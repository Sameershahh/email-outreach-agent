/**
 * In-memory sliding window rate limiter for authentication and sensitive API endpoints.
 *
 * NOTE: In Vercel serverless, each function invocation has its own memory.
 * This rate limiter works within a single invocation but NOT across invocations.
 * For true distributed rate limiting, use Upstash Redis or similar.
 */

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

// In serverless, this resets on cold start. That's acceptable for basic protection.
const rateLimitStore = new Map<string, RateLimitRecord>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
}

export function checkRateLimit(
  identifier: string,
  maxAttempts = 5,
  windowSeconds = 60
): RateLimitResult {
  const now = Date.now();
  const record = rateLimitStore.get(identifier);

  if (!record || now > record.resetAt) {
    rateLimitStore.set(identifier, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return {
      allowed: true,
      remaining: maxAttempts - 1,
      resetSeconds: windowSeconds,
    };
  }

  if (record.count >= maxAttempts) {
    const remainingTime = Math.ceil((record.resetAt - now) / 1000);
    return {
      allowed: false,
      remaining: 0,
      resetSeconds: Math.max(remainingTime, 1),
    };
  }

  record.count += 1;
  const remainingTime = Math.ceil((record.resetAt - now) / 1000);
  return {
    allowed: true,
    remaining: maxAttempts - record.count,
    resetSeconds: Math.max(remainingTime, 1),
  };
}

export function resetRateLimit(identifier: string): void {
  rateLimitStore.delete(identifier);
}
