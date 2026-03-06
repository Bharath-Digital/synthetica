import { createMiddleware } from 'hono/factory';
import type { HonoEnv } from '../types.js';
import { RATE_LIMITS } from '@synthetica/shared';

// In-memory rate limit store
// WARNING: This is per-worker instance and NOT suitable for production.
// TODO: Migrate to Cloudflare Durable Objects or KV for distributed rate limiting.
// See: https://developers.cloudflare.com/durable-objects/
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

// Clean up expired entries periodically
function cleanupExpiredEntries(): void {
  const now = Date.now();
  for (const [key, value] of rateLimitStore.entries()) {
    if (value.resetAt < now) {
      rateLimitStore.delete(key);
    }
  }
}

// Run cleanup every 60 seconds
let lastCleanup = Date.now();

export const rateLimitMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
  // Periodic cleanup
  const now = Date.now();
  if (now - lastCleanup > 60000) {
    cleanupExpiredEntries();
    lastCleanup = now;
  }

  // Determine rate limit based on route
  const path = c.req.path;
  let limit: { readonly requests: number; readonly windowMs: number } = RATE_LIMITS.default;

  if (path.includes('/cise')) {
    limit = RATE_LIMITS.cise;
  } else if (path.includes('/strategy')) {
    limit = RATE_LIMITS.strategy;
  }

  // Get identifier (prefer user ID, fallback to IP)
  const user = c.get('user');
  const ip = c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown';
  const identifier = user?.id || ip;
  const key = `${identifier}:${path.split('/').slice(0, 4).join('/')}`;

  // Check rate limit
  const entry = rateLimitStore.get(key);

  if (entry) {
    if (entry.resetAt < now) {
      // Window expired, reset
      rateLimitStore.set(key, { count: 1, resetAt: now + limit.windowMs });
    } else if (entry.count >= limit.requests) {
      // Rate limit exceeded
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      c.header('X-RateLimit-Limit', limit.requests.toString());
      c.header('X-RateLimit-Remaining', '0');
      c.header('X-RateLimit-Reset', entry.resetAt.toString());
      c.header('Retry-After', retryAfter.toString());

      return c.json({
        success: false,
        error: `Rate limit exceeded. Try again in ${retryAfter} seconds.`,
      }, 429);
    } else {
      // Increment count
      entry.count++;
      c.header('X-RateLimit-Remaining', (limit.requests - entry.count).toString());
    }
  } else {
    // New entry
    rateLimitStore.set(key, { count: 1, resetAt: now + limit.windowMs });
  }

  c.header('X-RateLimit-Limit', limit.requests.toString());

  await next();
});
