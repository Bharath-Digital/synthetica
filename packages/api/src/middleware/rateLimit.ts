import { createMiddleware } from 'hono/factory';
import type { HonoEnv } from '../types.js';
import { RATE_LIMITS } from '@synthetica/shared';

/**
 * Rate Limit Store Abstraction
 *
 * This implementation supports two backends:
 * 1. Cloudflare KV (production) - Distributed, persistent, works across workers
 * 2. In-memory Map (fallback) - For local development or when KV is unavailable
 *
 * To enable KV in production:
 * 1. Create a KV namespace in Cloudflare dashboard
 * 2. Add binding in wrangler.toml: [[kv_namespaces]] binding = "RATE_LIMIT_KV"
 * 3. The middleware will automatically use KV when the binding is present
 *
 * KV Schema:
 * - Key: `ratelimit:${identifier}:${pathPrefix}` (e.g., "ratelimit:user123:/api/v1/cise")
 * - Value: JSON `{ count: number, resetAt: number }`
 * - TTL: Set to windowMs / 1000 seconds for automatic expiration
 */

// In-memory fallback store (used when KV is unavailable)
const inMemoryStore = new Map<string, { count: number; resetAt: number }>();

/** Rate limit entry stored in KV or memory */
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

/** Gets rate limit entry from KV or in-memory store */
async function getEntry(
  kv: KVNamespace | undefined,
  key: string
): Promise<RateLimitEntry | null> {
  if (kv) {
    const value = await kv.get(key, 'json');
    return value as RateLimitEntry | null;
  }
  return inMemoryStore.get(key) ?? null;
}

/** Sets rate limit entry in KV or in-memory store */
async function setEntry(
  kv: KVNamespace | undefined,
  key: string,
  entry: RateLimitEntry,
  ttlSeconds: number
): Promise<void> {
  if (kv) {
    await kv.put(key, JSON.stringify(entry), { expirationTtl: ttlSeconds });
  } else {
    inMemoryStore.set(key, entry);
  }
}

// Clean up expired entries periodically (in-memory only, KV handles TTL automatically)
function cleanupExpiredEntries(): void {
  const now = Date.now();
  for (const [key, value] of inMemoryStore.entries()) {
    if (value.resetAt < now) {
      inMemoryStore.delete(key);
    }
  }
}

// Run cleanup every 60 seconds
let lastCleanup = Date.now();

export const rateLimitMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
  // Get KV binding if available (production), otherwise use in-memory fallback
  const kv = c.env.RATE_LIMIT_KV;

  // Periodic cleanup for in-memory store only (KV uses TTL)
  const now = Date.now();
  if (!kv && now - lastCleanup > 60000) {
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
  const key = `ratelimit:${identifier}:${path.split('/').slice(0, 4).join('/')}`;

  // Check rate limit
  const entry = await getEntry(kv, key);
  const ttlSeconds = Math.ceil(limit.windowMs / 1000);

  if (entry) {
    if (entry.resetAt < now) {
      // Window expired, reset
      await setEntry(kv, key, { count: 1, resetAt: now + limit.windowMs }, ttlSeconds);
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
      await setEntry(kv, key, entry, ttlSeconds);
      c.header('X-RateLimit-Remaining', (limit.requests - entry.count).toString());
    }
  } else {
    // New entry
    await setEntry(kv, key, { count: 1, resetAt: now + limit.windowMs }, ttlSeconds);
  }

  c.header('X-RateLimit-Limit', limit.requests.toString());

  await next();
});
