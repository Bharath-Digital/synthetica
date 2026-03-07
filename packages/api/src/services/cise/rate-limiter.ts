// @ts-nocheck
/**
 * Per-Domain Rate Limiter for CISE Scrapers
 *
 * Enforces configurable delays between requests to different domains
 * to avoid detection and respect rate limits.
 *
 * Features:
 * - D1 persistence for distributed rate limiting across workers
 * - In-memory fallback when D1 is unavailable
 * - Configurable per-domain delays
 * - Async waiting for rate limit slots
 */

import type { D1Database } from '@cloudflare/workers-types';

/** Domain rate limit configuration (delay in milliseconds) */
export interface DomainRateLimits {
  /** Amazon: 2 seconds between requests */
  amazon: number;
  /** Reddit: 1 second (unofficial API guideline) */
  reddit: number;
  /** YouTube: 0.5 seconds (API is less strict) */
  youtube: number;
  /** Meta/Facebook: 1 second */
  meta: number;
  /** Quora: 1 second */
  quora: number;
  /** Default for unknown domains */
  default: number;
}

/** Default rate limits in milliseconds */
const DEFAULT_RATE_LIMITS: DomainRateLimits = {
  amazon: 2000,
  reddit: 1000,
  youtube: 500,
  meta: 1000,
  quora: 1000,
  default: 1000,
};

/** Rate limiter state for a domain */
interface DomainRateState {
  domain: string;
  lastRequestAt: number;
  requestCount: number;
}

/** D1 table name for rate limit tracking */
const RATE_LIMIT_TABLE = 'cise_rate_limits';

/**
 * Extracts the normalized domain key from a URL or domain string.
 * Maps specific hostnames to their platform keys.
 */
function normalizeDomain(domainOrUrl: string): string {
  let hostname: string;

  try {
    const url = new URL(domainOrUrl);
    hostname = url.hostname.toLowerCase();
  } catch {
    hostname = domainOrUrl.toLowerCase().trim();
  }

  // Map hostnames to platform keys
  if (hostname.includes('amazon.') || hostname.includes('amzn.')) {
    return 'amazon';
  }
  if (hostname.includes('reddit.com') || hostname.includes('redd.it')) {
    return 'reddit';
  }
  if (hostname.includes('youtube.com') || hostname.includes('youtu.be') || hostname.includes('googleapis.com')) {
    return 'youtube';
  }
  if (hostname.includes('facebook.com') || hostname.includes('fb.com') || hostname.includes('instagram.com') || hostname.includes('meta.com')) {
    return 'meta';
  }
  if (hostname.includes('quora.com')) {
    return 'quora';
  }

  // Return the full hostname for unknown domains
  return hostname;
}

/**
 * Gets the rate limit delay for a domain.
 */
function getRateLimitForDomain(
  domain: string,
  limits: Partial<DomainRateLimits>
): number {
  const normalized = normalizeDomain(domain);
  const mergedLimits = { ...DEFAULT_RATE_LIMITS, ...limits };

  if (normalized in mergedLimits) {
    return mergedLimits[normalized as keyof DomainRateLimits];
  }

  return mergedLimits.default;
}

/**
 * Per-domain rate limiter using D1 for persistence.
 */
export class RateLimiter {
  private db: D1Database | null;
  private rateLimits: DomainRateLimits;
  private inMemoryState: Map<string, DomainRateState> = new Map();
  private pendingWaits: Map<string, Promise<void>> = new Map();
  private initialized = false;

  constructor(
    db: D1Database | null,
    rateLimits: Partial<DomainRateLimits> = {}
  ) {
    this.db = db;
    this.rateLimits = { ...DEFAULT_RATE_LIMITS, ...rateLimits };
  }

  /**
   * Ensures the rate limit table exists in D1.
   */
  async initialize(): Promise<void> {
    if (this.initialized || !this.db) {
      return;
    }

    try {
      await this.db.exec(`
        CREATE TABLE IF NOT EXISTS ${RATE_LIMIT_TABLE} (
          domain TEXT PRIMARY KEY,
          last_request_at INTEGER NOT NULL,
          request_count INTEGER DEFAULT 0
        )
      `);
      this.initialized = true;
    } catch (error) {
      console.warn('[RateLimiter] Failed to initialize D1 table, using in-memory fallback:', error);
      this.db = null;
    }
  }

  /**
   * Checks if a request can be made to the domain right now.
   * Returns true if the rate limit allows, false otherwise.
   */
  async canRequest(domain: string): Promise<boolean> {
    const normalized = normalizeDomain(domain);
    const rateLimit = this.rateLimits[normalized as keyof DomainRateLimits]
      ?? this.rateLimits.default;
    const now = Date.now();

    const lastRequestAt = await this.getLastRequestTime(normalized);
    const elapsed = now - lastRequestAt;

    return elapsed >= rateLimit;
  }

  /**
   * Records that a request was made to the domain.
   * Updates both D1 (if available) and in-memory state.
   */
  async recordRequest(domain: string): Promise<void> {
    const normalized = normalizeDomain(domain);
    const now = Date.now();

    // Update in-memory state
    const existing = this.inMemoryState.get(normalized);
    this.inMemoryState.set(normalized, {
      domain: normalized,
      lastRequestAt: now,
      requestCount: (existing?.requestCount ?? 0) + 1,
    });

    // Update D1 if available
    if (this.db) {
      try {
        await this.db
          .prepare(
            `INSERT INTO ${RATE_LIMIT_TABLE} (domain, last_request_at, request_count)
             VALUES (?, ?, 1)
             ON CONFLICT(domain) DO UPDATE SET
               last_request_at = excluded.last_request_at,
               request_count = request_count + 1`
          )
          .bind(normalized, now)
          .run();
      } catch (error) {
        console.warn(`[RateLimiter] Failed to persist rate limit for ${normalized}:`, error);
      }
    }
  }

  /**
   * Waits until a request can be made to the domain.
   * Handles concurrent waits by queuing them properly.
   */
  async waitForSlot(domain: string): Promise<void> {
    const normalized = normalizeDomain(domain);
    const rateLimit = this.rateLimits[normalized as keyof DomainRateLimits]
      ?? this.rateLimits.default;

    // Wait for any pending wait on this domain
    const pendingWait = this.pendingWaits.get(normalized);
    if (pendingWait) {
      await pendingWait;
    }

    const lastRequestAt = await this.getLastRequestTime(normalized);
    const now = Date.now();
    const elapsed = now - lastRequestAt;
    const waitTime = Math.max(0, rateLimit - elapsed);

    if (waitTime > 0) {
      // Create a new pending wait promise
      const waitPromise = new Promise<void>((resolve) => {
        setTimeout(resolve, waitTime);
      });
      this.pendingWaits.set(normalized, waitPromise);

      try {
        await waitPromise;
      } finally {
        this.pendingWaits.delete(normalized);
      }
    }
  }

  /**
   * Gets the delay time until the next allowed request.
   * Returns 0 if a request can be made immediately.
   */
  async getDelayUntilNextRequest(domain: string): Promise<number> {
    const normalized = normalizeDomain(domain);
    const rateLimit = this.rateLimits[normalized as keyof DomainRateLimits]
      ?? this.rateLimits.default;

    const lastRequestAt = await this.getLastRequestTime(normalized);
    const now = Date.now();
    const elapsed = now - lastRequestAt;

    return Math.max(0, rateLimit - elapsed);
  }

  /**
   * Gets the configured rate limit for a domain in milliseconds.
   */
  getRateLimit(domain: string): number {
    const normalized = normalizeDomain(domain);
    return this.rateLimits[normalized as keyof DomainRateLimits]
      ?? this.rateLimits.default;
  }

  /**
   * Updates the rate limit for a domain.
   */
  setRateLimit(domain: string, delayMs: number): void {
    const normalized = normalizeDomain(domain);
    (this.rateLimits as Record<string, number>)[normalized] = delayMs;
  }

  /**
   * Gets statistics for all tracked domains.
   */
  async getStats(): Promise<{
    domains: Array<{
      domain: string;
      lastRequestAt: Date;
      requestCount: number;
      rateLimit: number;
      canRequest: boolean;
    }>;
  }> {
    const domains: Array<{
      domain: string;
      lastRequestAt: Date;
      requestCount: number;
      rateLimit: number;
      canRequest: boolean;
    }> = [];

    // Gather from in-memory state
    for (const [domain, state] of this.inMemoryState) {
      const rateLimit = this.rateLimits[domain as keyof DomainRateLimits]
        ?? this.rateLimits.default;
      const now = Date.now();
      const elapsed = now - state.lastRequestAt;

      domains.push({
        domain,
        lastRequestAt: new Date(state.lastRequestAt),
        requestCount: state.requestCount,
        rateLimit,
        canRequest: elapsed >= rateLimit,
      });
    }

    // Merge with D1 data if available
    if (this.db) {
      try {
        const result = await this.db
          .prepare(`SELECT domain, last_request_at, request_count FROM ${RATE_LIMIT_TABLE}`)
          .all<{ domain: string; last_request_at: number; request_count: number }>();

        if (result.results) {
          for (const row of result.results) {
            // Skip if already in domains array
            if (domains.some((d) => d.domain === row.domain)) {
              continue;
            }

            const rateLimit = this.rateLimits[row.domain as keyof DomainRateLimits]
              ?? this.rateLimits.default;
            const now = Date.now();
            const elapsed = now - row.last_request_at;

            domains.push({
              domain: row.domain,
              lastRequestAt: new Date(row.last_request_at),
              requestCount: row.request_count,
              rateLimit,
              canRequest: elapsed >= rateLimit,
            });
          }
        }
      } catch (error) {
        console.warn('[RateLimiter] Failed to fetch D1 stats:', error);
      }
    }

    return { domains };
  }

  /**
   * Resets rate limit tracking for a domain.
   */
  async reset(domain?: string): Promise<void> {
    if (domain) {
      const normalized = normalizeDomain(domain);
      this.inMemoryState.delete(normalized);

      if (this.db) {
        try {
          await this.db
            .prepare(`DELETE FROM ${RATE_LIMIT_TABLE} WHERE domain = ?`)
            .bind(normalized)
            .run();
        } catch (error) {
          console.warn(`[RateLimiter] Failed to reset D1 for ${normalized}:`, error);
        }
      }
    } else {
      // Reset all
      this.inMemoryState.clear();

      if (this.db) {
        try {
          await this.db.exec(`DELETE FROM ${RATE_LIMIT_TABLE}`);
        } catch (error) {
          console.warn('[RateLimiter] Failed to reset D1:', error);
        }
      }
    }
  }

  /**
   * Gets the last request time for a domain.
   * Checks in-memory first, then D1.
   */
  private async getLastRequestTime(normalizedDomain: string): Promise<number> {
    // Check in-memory first
    const inMemory = this.inMemoryState.get(normalizedDomain);
    if (inMemory) {
      return inMemory.lastRequestAt;
    }

    // Check D1 if available
    if (this.db) {
      try {
        const result = await this.db
          .prepare(`SELECT last_request_at FROM ${RATE_LIMIT_TABLE} WHERE domain = ?`)
          .bind(normalizedDomain)
          .first<{ last_request_at: number }>();

        if (result?.last_request_at) {
          // Cache in memory
          this.inMemoryState.set(normalizedDomain, {
            domain: normalizedDomain,
            lastRequestAt: result.last_request_at,
            requestCount: 0,
          });
          return result.last_request_at;
        }
      } catch (error) {
        console.warn(`[RateLimiter] Failed to fetch last request time for ${normalizedDomain}:`, error);
      }
    }

    // No record found - allow immediate request
    return 0;
  }
}

/**
 * Creates a RateLimiter with default configuration.
 */
export function createRateLimiter(
  db: D1Database | null,
  customLimits?: Partial<DomainRateLimits>
): RateLimiter {
  return new RateLimiter(db, customLimits);
}

/**
 * Helper to wrap a fetch-like function with rate limiting.
 */
export function withRateLimit(
  rateLimiter: RateLimiter,
  fetchFn: typeof fetch
): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url;

    // Wait for rate limit slot
    await rateLimiter.waitForSlot(url);

    // Record the request
    await rateLimiter.recordRequest(url);

    // Make the request
    return fetchFn(input, init);
  };
}

export { DEFAULT_RATE_LIMITS };
