/**
 * Performance Middleware for Hono
 *
 * Provides request timing, ETag generation for GET responses,
 * and request deduplication within a 1-second window.
 */

import { createMiddleware } from 'hono/factory';
import type { HonoEnv } from '../types.js';

/** Threshold for logging slow requests (2 seconds) */
const SLOW_REQUEST_THRESHOLD_MS = 2000;

/** Request deduplication window (1 second) */
const DEDUP_WINDOW_MS = 1000;

/** In-memory cache for request deduplication */
interface CachedResponse {
  body: string;
  status: number;
  headers: Record<string, string>;
  timestamp: number;
  etag: string;
}

const requestCache = new Map<string, CachedResponse>();

/**
 * Generates an ETag from response body using SHA-256
 */
async function generateETag(body: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(body);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray
    .slice(0, 8) // Use first 8 bytes for shorter ETag
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `"${hashHex}"`;
}

/**
 * Creates a cache key for request deduplication
 */
function getCacheKey(method: string, path: string, query: string): string {
  return `${method}:${path}:${query}`;
}

/**
 * Cleans expired entries from request cache
 */
function cleanExpiredCache(): void {
  const now = Date.now();
  for (const [key, entry] of requestCache.entries()) {
    if (now - entry.timestamp > DEDUP_WINDOW_MS) {
      requestCache.delete(key);
    }
  }
}

/**
 * Performance middleware for Hono
 *
 * Features:
 * - Request timing with X-Response-Time header
 * - Log slow requests (>2s) to console
 * - ETag generation for GET responses
 * - Request deduplication for identical GET requests within 1s
 */
export const performanceMiddleware = createMiddleware<HonoEnv>(
  async (c, next) => {
    const startTime = Date.now();
    const method = c.req.method;
    const path = c.req.path;

    // Clean expired cache entries periodically
    if (requestCache.size > 100) {
      cleanExpiredCache();
    }

    // Check for duplicate GET request within dedup window
    if (method === 'GET') {
      const url = new URL(c.req.url);
      const cacheKey = getCacheKey(method, path, url.search);
      const cached = requestCache.get(cacheKey);

      if (cached && Date.now() - cached.timestamp < DEDUP_WINDOW_MS) {
        // Check If-None-Match header for conditional GET
        const ifNoneMatch = c.req.header('If-None-Match');
        if (ifNoneMatch === cached.etag) {
          return c.body(null, 304);
        }

        // Return cached response
        const duration = Date.now() - startTime;
        const response = new Response(cached.body, {
          status: cached.status,
          headers: {
            ...cached.headers,
            'X-Response-Time': `${duration}ms`,
            'X-Cache': 'HIT',
            ETag: cached.etag,
          },
        });
        return response;
      }
    }

    // Process request
    await next();

    // Calculate duration
    const duration = Date.now() - startTime;

    // Log slow requests
    if (duration > SLOW_REQUEST_THRESHOLD_MS) {
      console.warn(
        `Slow request: ${method} ${path} took ${duration}ms (threshold: ${SLOW_REQUEST_THRESHOLD_MS}ms)`
      );
    }

    // Add response time header
    c.header('X-Response-Time', `${duration}ms`);

    // For GET responses, generate ETag and cache for deduplication
    if (method === 'GET' && c.res.ok) {
      const contentType = c.res.headers.get('Content-Type') || '';

      // Only cache JSON responses
      if (contentType.includes('application/json')) {
        try {
          const body = await c.res.clone().text();
          const etag = await generateETag(body);

          // Check If-None-Match for conditional GET
          const ifNoneMatch = c.req.header('If-None-Match');
          if (ifNoneMatch === etag) {
            return c.body(null, 304);
          }

          // Set ETag header
          c.header('ETag', etag);
          c.header('X-Cache', 'MISS');

          // Cache the response for deduplication
          const url = new URL(c.req.url);
          const cacheKey = getCacheKey(method, path, url.search);

          const headers: Record<string, string> = {};
          c.res.headers.forEach((value, key) => {
            headers[key] = value;
          });

          requestCache.set(cacheKey, {
            body,
            status: c.res.status,
            headers,
            timestamp: Date.now(),
            etag,
          });
        } catch {
          // Ignore errors in ETag generation/caching
        }
      }
    }
  }
);

/**
 * Clears the request deduplication cache
 * Useful for testing or manual cache invalidation
 */
export function clearPerformanceCache(): void {
  requestCache.clear();
}

/**
 * Gets the current size of the deduplication cache
 */
export function getPerformanceCacheSize(): number {
  return requestCache.size;
}
