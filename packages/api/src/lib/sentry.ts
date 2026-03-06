/**
 * Sentry Integration Library
 *
 * Manual Sentry integration for Cloudflare Workers using HTTP transport.
 * Provides functions for capturing exceptions and messages.
 */

import type { Env } from '../types.js';

/**
 * Sentry event severity level
 */
export type SentryLevel = 'fatal' | 'error' | 'warning' | 'info' | 'debug';

/**
 * Context data for Sentry events
 */
export interface SentryContext {
  orgId?: string;
  brandId?: string;
  route?: string;
  requestId?: string;
  userId?: string;
  [key: string]: string | number | boolean | undefined;
}

/**
 * Tags for Sentry events
 */
export interface SentryTags {
  environment?: string;
  service?: string;
  version?: string;
  [key: string]: string | undefined;
}

/**
 * Filters out undefined values from tags
 */
function filterDefinedTags(tags: SentryTags): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(tags)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Sentry event payload
 */
interface SentryEvent {
  event_id: string;
  timestamp: number;
  platform: 'javascript';
  level: SentryLevel;
  logger?: string;
  transaction?: string;
  server_name?: string;
  release?: string;
  environment?: string;
  message?: {
    formatted: string;
  };
  exception?: {
    values: Array<{
      type: string;
      value: string;
      stacktrace?: {
        frames: Array<{
          filename?: string;
          function?: string;
          lineno?: number;
          colno?: number;
          in_app?: boolean;
        }>;
      };
    }>;
  };
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  contexts?: {
    trace?: {
      trace_id: string;
      span_id: string;
      op?: string;
    };
    [key: string]: unknown;
  };
  request?: {
    method?: string;
    url?: string;
    headers?: Record<string, string>;
  };
  user?: {
    id?: string;
    email?: string;
    ip_address?: string;
  };
}

/**
 * Parse Sentry DSN into components
 */
interface ParsedDSN {
  protocol: string;
  publicKey: string;
  host: string;
  projectId: string;
}

function parseDSN(dsn: string): ParsedDSN | null {
  try {
    const url = new URL(dsn);
    const pathParts = url.pathname.split('/').filter(Boolean);
    const projectId = pathParts[pathParts.length - 1] || '';

    return {
      protocol: url.protocol.replace(':', ''),
      publicKey: url.username,
      host: url.host,
      projectId,
    };
  } catch {
    return null;
  }
}

/**
 * Generate a unique event ID
 */
function generateEventId(): string {
  const chars = '0123456789abcdef';
  let result = '';
  for (let i = 0; i < 32; i++) {
    result += chars[Math.floor(Math.random() * 16)];
  }
  return result;
}

/**
 * Parse error stack trace into frames
 */
function parseStackTrace(stack?: string): Array<{
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
}> {
  if (!stack) return [];

  const frames: Array<{
    filename?: string;
    function?: string;
    lineno?: number;
    colno?: number;
    in_app?: boolean;
  }> = [];

  const lines = stack.split('\n').slice(1); // Skip the error message line

  for (const line of lines) {
    const match = line.match(/^\s*at\s+(?:(.+?)\s+\()?(.+?):(\d+):(\d+)\)?$/);
    if (match) {
      frames.push({
        function: match[1] || '<anonymous>',
        filename: match[2],
        lineno: parseInt(match[3]!, 10),
        colno: parseInt(match[4]!, 10),
        in_app: !match[2]?.includes('node_modules'),
      });
    }
  }

  // Sentry expects frames in reverse order (oldest first)
  return frames.reverse();
}

/**
 * Sentry client for Cloudflare Workers
 */
export class SentryClient {
  private readonly dsn: ParsedDSN | null;
  private readonly environment: string;
  private readonly release?: string;
  private readonly defaultTags: SentryTags;

  constructor(options: {
    dsn?: string;
    environment?: string;
    release?: string;
    tags?: SentryTags;
  }) {
    this.dsn = options.dsn ? parseDSN(options.dsn) : null;
    this.environment = options.environment || 'production';
    this.release = options.release;
    this.defaultTags = options.tags || {};
  }

  /**
   * Check if Sentry is configured
   */
  isEnabled(): boolean {
    return this.dsn !== null;
  }

  /**
   * Capture an exception and send to Sentry
   */
  async captureException(
    error: Error,
    options?: {
      level?: SentryLevel;
      context?: SentryContext;
      tags?: SentryTags;
      request?: Request;
      user?: { id?: string; email?: string };
    }
  ): Promise<string | null> {
    if (!this.dsn) return null;

    const eventId = generateEventId();
    const event: SentryEvent = {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      level: options?.level || 'error',
      environment: this.environment,
      release: this.release,
      exception: {
        values: [
          {
            type: error.name,
            value: error.message,
            stacktrace: {
              frames: parseStackTrace(error.stack),
            },
          },
        ],
      },
      tags: filterDefinedTags({
        ...this.defaultTags,
        ...options?.tags,
      }),
      extra: options?.context,
    };

    if (options?.request) {
      event.request = {
        method: options.request.method,
        url: options.request.url,
        headers: Object.fromEntries(
          [...options.request.headers.entries()]
            .filter(([key]) => !['authorization', 'cookie'].includes(key.toLowerCase()))
        ),
      };
      event.transaction = new URL(options.request.url).pathname;
    }

    if (options?.user) {
      event.user = options.user;
    }

    await this.sendEvent(event);
    return eventId;
  }

  /**
   * Capture a message and send to Sentry
   */
  async captureMessage(
    message: string,
    options?: {
      level?: SentryLevel;
      context?: SentryContext;
      tags?: SentryTags;
      request?: Request;
    }
  ): Promise<string | null> {
    if (!this.dsn) return null;

    const eventId = generateEventId();
    const event: SentryEvent = {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      level: options?.level || 'info',
      environment: this.environment,
      release: this.release,
      message: {
        formatted: message,
      },
      tags: filterDefinedTags({
        ...this.defaultTags,
        ...options?.tags,
      }),
      extra: options?.context,
    };

    if (options?.request) {
      event.request = {
        method: options.request.method,
        url: options.request.url,
      };
      event.transaction = new URL(options.request.url).pathname;
    }

    await this.sendEvent(event);
    return eventId;
  }

  /**
   * Start a performance transaction
   */
  startTransaction(name: string, op: string): SentryTransaction {
    return new SentryTransaction(this, name, op);
  }

  /**
   * Send event to Sentry ingest API
   */
  async sendEvent(event: SentryEvent): Promise<void> {
    if (!this.dsn) return;

    const url = `https://${this.dsn.host}/api/${this.dsn.projectId}/store/`;

    const headers = {
      'Content-Type': 'application/json',
      'X-Sentry-Auth': [
        'Sentry sentry_version=7',
        `sentry_client=synthetica-cf-workers/1.0.0`,
        `sentry_key=${this.dsn.publicKey}`,
      ].join(', '),
    };

    try {
      // Use waitUntil if available to not block response
      await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(event),
      });
    } catch (err) {
      // Silently fail - don't break the app if Sentry is down
      console.error('Failed to send event to Sentry:', err);
    }
  }
}

/**
 * Performance transaction for tracing
 */
export class SentryTransaction {
  private readonly client: SentryClient;
  private readonly name: string;
  private readonly op: string;
  private readonly traceId: string;
  private readonly spanId: string;
  private readonly startTime: number;
  private spans: Array<{
    spanId: string;
    parentSpanId: string;
    op: string;
    description: string;
    startTime: number;
    endTime?: number;
  }> = [];

  constructor(client: SentryClient, name: string, op: string) {
    this.client = client;
    this.name = name;
    this.op = op;
    this.traceId = generateEventId();
    this.spanId = generateEventId().slice(0, 16);
    this.startTime = Date.now();
  }

  /**
   * Start a child span
   */
  startSpan(op: string, description: string): { finish: () => void } {
    const span: {
      spanId: string;
      parentSpanId: string;
      op: string;
      description: string;
      startTime: number;
      endTime?: number;
    } = {
      spanId: generateEventId().slice(0, 16),
      parentSpanId: this.spanId,
      op,
      description,
      startTime: Date.now(),
    };
    this.spans.push(span);

    return {
      finish: () => {
        span.endTime = Date.now();
      },
    };
  }

  /**
   * Finish the transaction and send to Sentry
   */
  async finish(): Promise<void> {
    if (!this.client.isEnabled()) return;

    const endTime = Date.now();
    const duration = endTime - this.startTime;

    // Create transaction event
    const event: SentryEvent = {
      event_id: generateEventId(),
      timestamp: endTime / 1000,
      platform: 'javascript',
      level: 'info',
      transaction: this.name,
      contexts: {
        trace: {
          trace_id: this.traceId,
          span_id: this.spanId,
          op: this.op,
        },
      },
      extra: {
        duration_ms: duration,
        spans: this.spans.map(s => ({
          ...s,
          duration_ms: s.endTime ? s.endTime - s.startTime : null,
        })),
      },
      tags: {
        transaction: this.name,
        op: this.op,
      },
    };

    await this.client.sendEvent(event);
  }
}

// Global Sentry client instance (initialized lazily)
let globalClient: SentryClient | null = null;

/**
 * Initialize global Sentry client
 */
export function initSentry(env: Env & { SENTRY_DSN?: string }): SentryClient {
  if (!globalClient) {
    globalClient = new SentryClient({
      dsn: env.SENTRY_DSN,
      environment: env.API_VERSION === 'v1' ? 'production' : 'development',
      release: `synthetica-api@${env.API_VERSION || '1.0.0'}`,
      tags: {
        service: 'synthetica-api',
      },
    });
  }
  return globalClient;
}

/**
 * Get global Sentry client
 */
export function getSentry(): SentryClient | null {
  return globalClient;
}

/**
 * Capture exception using global client
 */
export async function captureException(
  error: Error,
  options?: Parameters<SentryClient['captureException']>[1]
): Promise<string | null> {
  return globalClient?.captureException(error, options) ?? null;
}

/**
 * Capture message using global client
 */
export async function captureMessage(
  message: string,
  options?: Parameters<SentryClient['captureMessage']>[1]
): Promise<string | null> {
  return globalClient?.captureMessage(message, options) ?? null;
}
