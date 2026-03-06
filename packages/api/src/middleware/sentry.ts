/**
 * Sentry Middleware for Hono on Cloudflare Workers
 *
 * Captures unhandled errors, slow requests, LLM API failures,
 * and scraping failures. Provides transaction tracing for
 * strategy sessions and CISE scraping operations.
 */

import { createMiddleware } from 'hono/factory';
import type { HonoEnv, Env } from '../types.js';
import {
  SentryClient,
  initSentry,
  type SentryContext,
  type SentryLevel,
} from '../lib/sentry.js';

/** Threshold for slow request warnings (5 seconds) */
const SLOW_REQUEST_THRESHOLD_MS = 5000;

/** Threshold for very slow requests (10 seconds) */
const VERY_SLOW_REQUEST_THRESHOLD_MS = 10000;

/**
 * Extended environment with Sentry DSN
 */
interface SentryEnv extends Env {
  SENTRY_DSN?: string;
}

/**
 * Extended Hono environment with Sentry
 */
type SentryHonoEnv = {
  Bindings: SentryEnv;
  Variables: HonoEnv['Variables'] & {
    sentry?: SentryClient;
    sentryTransaction?: {
      finish: () => Promise<void>;
      startSpan: (op: string, description: string) => { finish: () => void };
    };
  };
};

/**
 * Sentry middleware for Hono
 *
 * Captures:
 * - Unhandled errors
 * - Slow requests (>5s warning, >10s error)
 * - LLM API failures
 * - Scraping failures
 *
 * Provides:
 * - Request context (org_id, brand_id, route, request_id)
 * - Performance transaction tracing
 */
export const sentryMiddleware = createMiddleware<SentryHonoEnv>(async (c, next) => {
  const startTime = Date.now();
  const requestId = c.get('requestId') || generateRequestId();

  // Initialize Sentry client
  const sentry = initSentry(c.env);

  // Set Sentry client in context for manual usage
  c.set('sentry', sentry);

  // Build context for Sentry events
  const user = c.get('user');
  const sentryContext: SentryContext = {
    requestId,
    route: c.req.path,
    method: c.req.method,
    orgId: user?.orgId,
    userId: user?.id,
  };

  // Start transaction for performance tracing
  const transactionOp = getTransactionOp(c.req.path);
  const transaction = sentry.startTransaction(c.req.path, transactionOp);
  c.set('sentryTransaction', transaction);

  try {
    // Process request
    await next();

    // Calculate duration
    const duration = Date.now() - startTime;

    // Check for slow requests
    if (duration > VERY_SLOW_REQUEST_THRESHOLD_MS) {
      await sentry.captureMessage(`Very slow request: ${c.req.path} (${duration}ms)`, {
        level: 'error',
        context: {
          ...sentryContext,
          durationMs: duration,
          threshold: VERY_SLOW_REQUEST_THRESHOLD_MS,
        },
        tags: {
          type: 'slow_request',
          severity: 'critical',
        },
        request: c.req.raw,
      });
    } else if (duration > SLOW_REQUEST_THRESHOLD_MS) {
      await sentry.captureMessage(`Slow request: ${c.req.path} (${duration}ms)`, {
        level: 'warning',
        context: {
          ...sentryContext,
          durationMs: duration,
          threshold: SLOW_REQUEST_THRESHOLD_MS,
        },
        tags: {
          type: 'slow_request',
          severity: 'warning',
        },
        request: c.req.raw,
      });
    }

    // Finish transaction
    await transaction.finish();
  } catch (error) {
    // Calculate duration
    const duration = Date.now() - startTime;

    // Capture unhandled error
    if (error instanceof Error) {
      const errorLevel = getErrorLevel(error);
      const errorType = getErrorType(error, c.req.path);

      await sentry.captureException(error, {
        level: errorLevel,
        context: {
          ...sentryContext,
          durationMs: duration,
          errorType,
        },
        tags: {
          type: errorType,
          route: c.req.path,
        },
        request: c.req.raw,
        user: user ? { id: user.id, email: user.email } : undefined,
      });
    }

    // Finish transaction
    await transaction.finish();

    // Re-throw to let Hono's error handler deal with it
    throw error;
  }
});

/**
 * Generate a unique request ID
 */
function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Determine transaction operation based on route
 */
function getTransactionOp(path: string): string {
  if (path.includes('/strategy')) {
    return 'strategy.session';
  }
  if (path.includes('/cise/scrape') || path.includes('/cise/packs/build')) {
    return 'cise.scraping';
  }
  if (path.includes('/cise')) {
    return 'cise.query';
  }
  if (path.includes('/shadow')) {
    return 'shadow.prediction';
  }
  if (path.includes('/personas')) {
    return 'personas.generation';
  }
  return 'http.request';
}

/**
 * Determine error level based on error type
 */
function getErrorLevel(error: Error): SentryLevel {
  const message = error.message.toLowerCase();

  // Critical errors
  if (message.includes('database') || message.includes('connection')) {
    return 'fatal';
  }

  // LLM API errors
  if (message.includes('openai') || message.includes('anthropic') || message.includes('llm')) {
    return 'error';
  }

  // Rate limiting
  if (message.includes('rate limit') || message.includes('429')) {
    return 'warning';
  }

  // Validation errors
  if (message.includes('validation') || message.includes('invalid')) {
    return 'warning';
  }

  return 'error';
}

/**
 * Categorize error type for tagging
 */
function getErrorType(error: Error, path: string): string {
  const message = error.message.toLowerCase();

  // LLM API failures
  if (message.includes('openai') || message.includes('anthropic') || message.includes('llm')) {
    return 'llm_api_failure';
  }

  // Scraping failures
  if (
    path.includes('/cise/scrape') ||
    message.includes('scrape') ||
    message.includes('crawl')
  ) {
    return 'scraping_failure';
  }

  // Database errors
  if (message.includes('database') || message.includes('sql') || message.includes('d1')) {
    return 'database_error';
  }

  // External API errors
  if (message.includes('fetch') || message.includes('api') || message.includes('request')) {
    return 'external_api_error';
  }

  // Authentication errors
  if (message.includes('auth') || message.includes('token') || message.includes('jwt')) {
    return 'auth_error';
  }

  // Validation errors
  if (message.includes('validation') || message.includes('invalid')) {
    return 'validation_error';
  }

  return 'unhandled_error';
}

/**
 * Helper to capture LLM API failures
 */
export async function captureLLMFailure(
  sentry: SentryClient,
  provider: string,
  error: Error,
  context: {
    model?: string;
    promptTokens?: number;
    orgId?: string;
    requestId?: string;
  }
): Promise<void> {
  await sentry.captureException(error, {
    level: 'error',
    context: {
      provider,
      ...context,
    },
    tags: {
      type: 'llm_api_failure',
      provider,
      model: context.model,
    },
  });
}

/**
 * Helper to capture scraping failures
 */
export async function captureScrapingFailure(
  sentry: SentryClient,
  platform: string,
  error: Error,
  context: {
    url?: string;
    category?: string;
    orgId?: string;
    requestId?: string;
  }
): Promise<void> {
  await sentry.captureException(error, {
    level: 'error',
    context: {
      platform,
      ...context,
    },
    tags: {
      type: 'scraping_failure',
      platform,
    },
  });
}

export { SentryClient };
