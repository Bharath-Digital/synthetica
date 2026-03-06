/**
 * D1-backed Cache with TTL support
 *
 * Provides a simple key-value cache backed by D1 database.
 * Supports TTL-based expiration and JSON serialization.
 *
 * D1 Table: _cache (key TEXT PRIMARY KEY, value TEXT, expires_at INTEGER)
 */

import type { D1Database } from '@cloudflare/workers-types';

/** Default TTL values in seconds */
export const DEFAULT_TTL = {
  /** CISE packs: 24 hours */
  CISE_PACK: 24 * 60 * 60,
  /** Demographics: 7 days */
  DEMOGRAPHICS: 7 * 24 * 60 * 60,
  /** Personas: 1 hour */
  PERSONAS: 60 * 60,
} as const;

/** Environment with D1 database */
interface CacheEnv {
  SYNTHETICA_DB: D1Database;
}

/**
 * Gets a cached value by key
 *
 * @param key - The cache key
 * @param env - Environment with D1 database
 * @returns The cached value or null if not found/expired
 *
 * @example
 * ```typescript
 * const pack = await get<CISEPackData>('cise:smartphones:IN', env);
 * if (pack) {
 *   // Use cached pack
 * }
 * ```
 */
export async function get<T>(key: string, env: CacheEnv): Promise<T | null> {
  try {
    const now = Math.floor(Date.now() / 1000);

    const result = await env.SYNTHETICA_DB.prepare(
      `SELECT value FROM _cache WHERE key = ? AND (expires_at IS NULL OR expires_at > ?)`
    )
      .bind(key, now)
      .first<{ value: string }>();

    if (!result) {
      return null;
    }

    return JSON.parse(result.value) as T;
  } catch (error) {
    console.error(`Cache get error for key "${key}":`, error);
    return null;
  }
}

/**
 * Sets a cached value with TTL
 *
 * @param key - The cache key
 * @param value - The value to cache (will be JSON serialized)
 * @param ttlSeconds - Time-to-live in seconds
 * @param env - Environment with D1 database
 *
 * @example
 * ```typescript
 * await set('cise:smartphones:IN', packData, DEFAULT_TTL.CISE_PACK, env);
 * ```
 */
export async function set<T>(
  key: string,
  value: T,
  ttlSeconds: number,
  env: CacheEnv
): Promise<void> {
  try {
    const now = Math.floor(Date.now() / 1000);
    const expiresAt = now + ttlSeconds;
    const serialized = JSON.stringify(value);

    await env.SYNTHETICA_DB.prepare(
      `INSERT OR REPLACE INTO _cache (key, value, expires_at) VALUES (?, ?, ?)`
    )
      .bind(key, serialized, expiresAt)
      .run();
  } catch (error) {
    console.error(`Cache set error for key "${key}":`, error);
  }
}

/**
 * Invalidates a cached value by key
 *
 * @param key - The cache key to invalidate
 * @param env - Environment with D1 database
 *
 * @example
 * ```typescript
 * await invalidate('cise:smartphones:IN', env);
 * ```
 */
export async function invalidate(key: string, env: CacheEnv): Promise<void> {
  try {
    await env.SYNTHETICA_DB.prepare(`DELETE FROM _cache WHERE key = ?`)
      .bind(key)
      .run();
  } catch (error) {
    console.error(`Cache invalidate error for key "${key}":`, error);
  }
}

/**
 * Invalidates all cache entries matching a prefix
 *
 * @param prefix - The key prefix to match
 * @param env - Environment with D1 database
 *
 * @example
 * ```typescript
 * await invalidateByPrefix('cise:smartphones:', env);
 * ```
 */
export async function invalidateByPrefix(
  prefix: string,
  env: CacheEnv
): Promise<void> {
  try {
    await env.SYNTHETICA_DB.prepare(`DELETE FROM _cache WHERE key LIKE ?`)
      .bind(`${prefix}%`)
      .run();
  } catch (error) {
    console.error(`Cache invalidateByPrefix error for "${prefix}":`, error);
  }
}

/**
 * Clears all expired cache entries
 *
 * @param env - Environment with D1 database
 * @returns Number of entries cleaned
 */
export async function cleanExpired(env: CacheEnv): Promise<number> {
  try {
    const now = Math.floor(Date.now() / 1000);

    const result = await env.SYNTHETICA_DB.prepare(
      `DELETE FROM _cache WHERE expires_at IS NOT NULL AND expires_at <= ?`
    )
      .bind(now)
      .run();

    return result.meta.changes ?? 0;
  } catch (error) {
    console.error('Cache cleanExpired error:', error);
    return 0;
  }
}

/**
 * Gets or sets a cached value using a factory function
 *
 * @param key - The cache key
 * @param factory - Function to generate value if not cached
 * @param ttlSeconds - Time-to-live in seconds
 * @param env - Environment with D1 database
 * @returns The cached or newly generated value
 *
 * @example
 * ```typescript
 * const pack = await getOrSet(
 *   'cise:smartphones:IN',
 *   () => buildCISEPack('smartphones', 'IN'),
 *   DEFAULT_TTL.CISE_PACK,
 *   env
 * );
 * ```
 */
export async function getOrSet<T>(
  key: string,
  factory: () => Promise<T>,
  ttlSeconds: number,
  env: CacheEnv
): Promise<T> {
  const cached = await get<T>(key, env);
  if (cached !== null) {
    return cached;
  }

  const value = await factory();
  await set(key, value, ttlSeconds, env);
  return value;
}

/**
 * Cache key builders for consistent key formatting
 */
export const CacheKeys = {
  cisePack: (category: string, geo: string) =>
    `cise:pack:${category.toLowerCase()}:${geo.toLowerCase()}`,

  demographics: (type: string, params: string) =>
    `demographics:${type}:${params}`,

  persona: (category: string, geo: string, id?: string) =>
    id
      ? `persona:${category.toLowerCase()}:${geo.toLowerCase()}:${id}`
      : `persona:${category.toLowerCase()}:${geo.toLowerCase()}`,

  brandPersonas: (brandId: string) => `brand:personas:${brandId}`,
} as const;
