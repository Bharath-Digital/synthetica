import { describe, expect, expectTypeOf, it, vi } from 'vitest';

vi.mock('@neondatabase/serverless', () => ({
  neon: vi.fn(),
}));

vi.mock('@synthetica/shared', () => ({
  generateId: vi.fn(() => 'generated-id'),
}));

import {
  sanitizePageData,
  sanitizePostData,
  sanitizeText,
  sanitizeUrl,
} from '../services/sanitizer.js';
import { checkBudget } from '../services/budget-tracker.js';
import { getPagePriority } from '../services/priority-tiers.js';
import { ApifyClient } from '../services/apify-client.js';
import type {
  DLQStats,
  DeadLetterEntry,
  DeadLetterSummary,
  DeadLetterType,
} from '../services/dead-letter-queue.js';

function createBudgetSqlMock(spend: {
  dailySpend: string | number | null;
  monthlySpend: string | number | null;
}) {
  return vi.fn(async (strings: TemplateStringsArray) => {
    const query = Array.from(strings)
      .join(' ')
      .replace(/\s+/g, ' ')
      .toLowerCase();

    if (query.includes("date_trunc('day', now())")) {
      return [{ total_spend: spend.dailySpend }];
    }

    if (query.includes("date_trunc('month', now())")) {
      return [{ total_spend: spend.monthlySpend }];
    }

    throw new Error(`Unexpected SQL query in test: ${query}`);
  });
}

async function createWebhookSignature(body: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    {
      name: 'HMAC',
      hash: 'SHA-256',
    },
    false,
    ['sign'],
  );

  const digest = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(body),
  );

  return `sha256=${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

describe('Apify integration helpers', () => {
  describe('sanitizer', () => {
    it('sanitizeText strips HTML tags', () => {
      expect(sanitizeText('<span>Hello</span> <strong>world</strong>')).toBe('Hello world');
    });

    it('sanitizeText strips script/style content', () => {
      expect(
        sanitizeText('<div>Safe</div><script>alert(1)</script><style>.x{}</style><p>Text</p>'),
      ).toBe('Safe\n\nText');
    });

    it('sanitizeText decodes HTML entities', () => {
      expect(sanitizeText('Fish &amp; Chips &lt;3 &#39;ok&#39;')).toBe("Fish & Chips <3 'ok'");
    });

    it('sanitizeText returns null for empty input', () => {
      expect(sanitizeText('   <div> </div>   ')).toBeNull();
      expect(sanitizeText(null)).toBeNull();
    });

    it('sanitizeUrl accepts facebook.com URLs', () => {
      expect(sanitizeUrl('http://WWW.FACEBOOK.com/synthetica/posts/123?ref=watch')).toBe(
        'https://www.facebook.com/synthetica/posts/123?ref=watch',
      );
    });

    it('sanitizeUrl rejects non-facebook URLs', () => {
      expect(sanitizeUrl('https://example.com/synthetica')).toBeNull();
    });

    it('sanitizeUrl returns null for invalid URLs', () => {
      expect(sanitizeUrl('http://[invalid')).toBeNull();
    });

    it('sanitizePageData clamps follower count to 0-1B range', () => {
      expect(sanitizePageData({ followerCount: '2.4b' }).followers).toBe(1_000_000_000);
      expect(sanitizePageData({ followerCount: '-99' }).followers).toBe(0);
    });

    it('sanitizePostData strips unexpected fields', () => {
      const sanitized = sanitizePostData({
        caption: '<b>Caption</b>',
        text: '<p>Body</p>',
        postUrl: 'facebook.com/synthetica/posts/1',
        mediaUrls: [
          'facebook.com/synthetica/photos/1',
          'https://example.com/not-allowed',
        ],
        likesCount: '25',
        commentsCount: '3',
        sharesCount: '2',
        viewsCount: '100',
        unexpectedField: 'remove me',
      });

      expect(sanitized).toEqual({
        caption: 'Caption',
        text: 'Body',
        postUrl: 'https://facebook.com/synthetica/posts/1',
        mediaUrls: ['https://facebook.com/synthetica/photos/1'],
        likes: 25,
        comments: 3,
        shares: 2,
        views: 100,
      });
      expect('unexpectedField' in sanitized).toBe(false);
    });
  });

  describe('budget tracker', () => {
    it('checkBudget returns allowed=true when under limits', async () => {
      const sql = createBudgetSqlMock({
        dailySpend: '12.50',
        monthlySpend: '110.75',
      });

      const result = await checkBudget(
        sql as unknown as Parameters<typeof checkBudget>[0],
        'org_123',
        50,
        500,
      );

      expect(result).toEqual({
        allowed: true,
        dailySpend: 12.5,
        monthlySpend: 110.75,
        dailyLimit: 50,
        monthlyLimit: 500,
      });
      expect(sql).toHaveBeenCalledTimes(2);
    });

    it('checkBudget returns allowed=false when daily limit exceeded', async () => {
      const sql = createBudgetSqlMock({
        dailySpend: 75,
        monthlySpend: 200,
      });

      const result = await checkBudget(
        sql as unknown as Parameters<typeof checkBudget>[0],
        'org_123',
        50,
        500,
      );

      expect(result.allowed).toBe(false);
      expect(result.dailySpend).toBe(75);
      expect(result.monthlySpend).toBe(200);
    });

    it('checkBudget returns allowed=false when monthly limit exceeded', async () => {
      const sql = createBudgetSqlMock({
        dailySpend: 20,
        monthlySpend: 650,
      });

      const result = await checkBudget(
        sql as unknown as Parameters<typeof checkBudget>[0],
        'org_123',
        50,
        500,
      );

      expect(result.allowed).toBe(false);
      expect(result.dailySpend).toBe(20);
      expect(result.monthlySpend).toBe(650);
    });
  });

  describe('circuit breaker priority tiers', () => {
    it.each([
      [null, { tier: 4, label: 'low', scrapeIntervalDays: 7 }],
      [999, { tier: 4, label: 'low', scrapeIntervalDays: 7 }],
      [1_000, { tier: 3, label: 'medium', scrapeIntervalDays: 3 }],
      [10_000, { tier: 2, label: 'high', scrapeIntervalDays: 2 }],
      [100_001, { tier: 1, label: 'critical', scrapeIntervalDays: 1 }],
    ])('getPagePriority returns the correct tier for %p followers', (followerCount, expected) => {
      expect(getPagePriority(followerCount)).toEqual(expected);
    });
  });

  describe('ApifyClient', () => {
    it('validateWebhookSignature returns true for valid signature', async () => {
      const body = JSON.stringify({ eventType: 'ACTOR.RUN.SUCCEEDED', resource: { id: 'run_123' } });
      const secret = 'webhook-secret';
      const signature = await createWebhookSignature(body, secret);

      await expect(ApifyClient.validateWebhookSignature(body, signature, secret)).resolves.toBe(true);
    });

    it('validateWebhookSignature returns false for invalid signature', async () => {
      const body = JSON.stringify({ eventType: 'ACTOR.RUN.FAILED', resource: { id: 'run_456' } });

      await expect(
        ApifyClient.validateWebhookSignature(body, 'sha256=deadbeef', 'webhook-secret'),
      ).resolves.toBe(false);
    });

    it('constructor validates token is provided', () => {
      expect(() => new ApifyClient({ token: '   ' })).toThrow(
        'ApifyClient requires a non-empty API token.',
      );
    });
  });

  describe('dead letter queue types', () => {
    it('type definitions are correct at compile time', () => {
      const type = 'webhook_failed' satisfies DeadLetterType;
      const entry = {
        id: 'dlq_1',
        orgId: 'org_123',
        type,
        runId: 'run_123',
        error: 'Webhook delivery failed',
        payload: { attempt: 1 },
        retryCount: 0,
        createdAt: '2026-03-16T12:00:00.000Z',
        lastRetryAt: '2026-03-16T12:05:00.000Z',
      } satisfies DeadLetterEntry;
      const summary = {
        id: 'dlq_1',
        type,
        error: 'Webhook delivery failed',
        retryCount: 0,
        createdAt: '2026-03-16T12:00:00.000Z',
        r2Key: 'dlq/org_123/2026-03-16/dlq_1.json',
      } satisfies DeadLetterSummary;
      const stats = {
        total: 1,
        byType: {
          [type]: 1,
        },
        oldestEntry: '2026-03-16T12:00:00.000Z',
      } satisfies DLQStats;

      expect(entry.type).toBe('webhook_failed');
      expect(summary.r2Key).toContain('/org_123/');
      expect(stats.byType.webhook_failed).toBe(1);
      expectTypeOf(entry).toEqualTypeOf<DeadLetterEntry>();
      expectTypeOf(summary).toEqualTypeOf<DeadLetterSummary>();
      expectTypeOf(stats).toEqualTypeOf<DLQStats>();
      expectTypeOf<DeadLetterType>().toEqualTypeOf<
        'webhook_failed' | 'processing_failed' | 'apify_error'
      >();
    });
  });
});
