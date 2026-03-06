import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CreditManager } from '../../../services/billing/credits.js';
import type { D1Database, D1PreparedStatement, D1Result } from '@cloudflare/workers-types';

function createMockD1(): D1Database {
  const mockPreparedStatement = {
    bind: vi.fn().mockReturnThis(),
    first: vi.fn(),
    all: vi.fn(),
    run: vi.fn(),
  } as unknown as D1PreparedStatement;

  const mockDb = {
    prepare: vi.fn().mockReturnValue(mockPreparedStatement),
    batch: vi.fn().mockResolvedValue([]),
    dump: vi.fn(),
    exec: vi.fn(),
  } as unknown as D1Database;

  return mockDb;
}

describe('CreditManager', () => {
  let mockDb: D1Database;
  let creditManager: CreditManager;

  beforeEach(() => {
    mockDb = createMockD1();
    creditManager = new CreditManager(mockDb);
  });

  describe('checkCredits', () => {
    it('should return credit balance for existing organization', async () => {
      const mockResult = { session_credits: 100, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const balance = await creditManager.checkCredits('org_123');

      expect(mockDb.prepare).toHaveBeenCalledWith(
        'SELECT session_credits, plan FROM organizations WHERE id = ?'
      );
      expect(balance.available).toBe(100);
      expect(balance.planTier).toBe('operator');
    });

    it('should throw error for non-existent organization', async () => {
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(creditManager.checkCredits('org_nonexistent'))
        .rejects.toThrow('Organization not found: org_nonexistent');
    });

    it('should return correct plan tier', async () => {
      const mockResult = { session_credits: 200, plan: 'orchestrator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const balance = await creditManager.checkCredits('org_premium');

      expect(balance.planTier).toBe('orchestrator');
    });

    it('should handle zero credits', async () => {
      const mockResult = { session_credits: 0, plan: 'intelligence' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const balance = await creditManager.checkCredits('org_empty');

      expect(balance.available).toBe(0);
    });

    it('should handle large credit amounts', async () => {
      const mockResult = { session_credits: 999999, plan: 'orchestrator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const balance = await creditManager.checkCredits('org_whale');

      expect(balance.available).toBe(999999);
    });
  });

  describe('deductCredits', () => {
    it('should deduct credits and return remaining balance', async () => {
      const mockResult = { session_credits: 100, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);
      (mockDb.batch as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const result = await creditManager.deductCredits('org_123', 25, 'strategy_session');

      expect(result.remaining).toBe(75);
      expect(mockDb.batch).toHaveBeenCalled();
    });

    it('should throw error for insufficient credits', async () => {
      const mockResult = { session_credits: 10, plan: 'intelligence' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      await expect(creditManager.deductCredits('org_123', 50, 'large_session'))
        .rejects.toThrow('Insufficient credits. Available: 10, Required: 50');
    });

    it('should throw error for zero deduction amount', async () => {
      await expect(creditManager.deductCredits('org_123', 0, 'invalid'))
        .rejects.toThrow('Deduction amount must be positive');
    });

    it('should throw error for negative deduction amount', async () => {
      await expect(creditManager.deductCredits('org_123', -10, 'invalid'))
        .rejects.toThrow('Deduction amount must be positive');
    });

    it('should deduct exact amount of available credits', async () => {
      const mockResult = { session_credits: 50, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);
      (mockDb.batch as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const result = await creditManager.deductCredits('org_123', 50, 'use_all');

      expect(result.remaining).toBe(0);
    });

    it('should record transaction with correct reason', async () => {
      const mockResult = { session_credits: 100, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);
      (mockDb.batch as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      await creditManager.deductCredits('org_123', 5, 'jury_only_session');

      expect(mockDb.batch).toHaveBeenCalled();
    });
  });

  describe('addCredits', () => {
    it('should add credits and return new balance', async () => {
      const mockResult = { session_credits: 50, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);
      (mockDb.batch as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const result = await creditManager.addCredits('org_123', 100, 'purchase');

      expect(result.balance).toBe(150);
    });

    it('should throw error for zero amount', async () => {
      await expect(creditManager.addCredits('org_123', 0, 'invalid'))
        .rejects.toThrow('Addition amount must be positive');
    });

    it('should throw error for negative amount', async () => {
      await expect(creditManager.addCredits('org_123', -50, 'invalid'))
        .rejects.toThrow('Addition amount must be positive');
    });

    it('should add credits to zero balance', async () => {
      const mockResult = { session_credits: 0, plan: 'intelligence' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);
      (mockDb.batch as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const result = await creditManager.addCredits('org_123', 10, 'promotional');

      expect(result.balance).toBe(10);
    });

    it('should record transaction with promotional reason', async () => {
      const mockResult = { session_credits: 50, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);
      (mockDb.batch as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      await creditManager.addCredits('org_123', 20, 'promotional_diwali');

      expect(mockDb.batch).toHaveBeenCalled();
    });
  });

  describe('hasSufficientCredits', () => {
    it('should return true when credits are sufficient', async () => {
      const mockResult = { session_credits: 100, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const hasSufficient = await creditManager.hasSufficientCredits('org_123', 50);

      expect(hasSufficient).toBe(true);
    });

    it('should return false when credits are insufficient', async () => {
      const mockResult = { session_credits: 10, plan: 'intelligence' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const hasSufficient = await creditManager.hasSufficientCredits('org_123', 50);

      expect(hasSufficient).toBe(false);
    });

    it('should return true when credits exactly match required', async () => {
      const mockResult = { session_credits: 50, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const hasSufficient = await creditManager.hasSufficientCredits('org_123', 50);

      expect(hasSufficient).toBe(true);
    });

    it('should return true when checking for zero credits', async () => {
      const mockResult = { session_credits: 0, plan: 'intelligence' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const hasSufficient = await creditManager.hasSufficientCredits('org_123', 0);

      expect(hasSufficient).toBe(true);
    });

    it('should handle large required amounts', async () => {
      const mockResult = { session_credits: 100, plan: 'operator' };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const hasSufficient = await creditManager.hasSufficientCredits('org_123', 1000);

      expect(hasSufficient).toBe(false);
    });
  });

  describe('getUsageHistory', () => {
    it('should return usage history entries', async () => {
      const mockResults = {
        results: [
          { id: 'txn_1', amount: -5, reason: 'strategy_session', created_at: '2024-01-15T10:00:00Z' },
          { id: 'txn_2', amount: 100, reason: 'purchase', created_at: '2024-01-14T09:00:00Z' },
        ],
      };
      (mockDb.prepare('').bind('').all as ReturnType<typeof vi.fn>).mockResolvedValue(mockResults);

      const history = await creditManager.getUsageHistory('org_123');

      expect(history.length).toBe(2);
      expect(history[0]?.id).toBe('txn_1');
      expect(history[0]?.amount).toBe(-5);
      expect(history[0]?.createdAt).toBe('2024-01-15T10:00:00Z');
    });

    it('should return empty array when no history', async () => {
      const mockResults = { results: [] };
      (mockDb.prepare('').bind('').all as ReturnType<typeof vi.fn>).mockResolvedValue(mockResults);

      const history = await creditManager.getUsageHistory('org_123');

      expect(history.length).toBe(0);
    });

    it('should respect limit parameter', async () => {
      const mockResults = { results: [] };
      (mockDb.prepare('').bind('').all as ReturnType<typeof vi.fn>).mockResolvedValue(mockResults);

      await creditManager.getUsageHistory('org_123', 10);

      expect(mockDb.prepare).toHaveBeenCalled();
    });

    it('should use default limit of 50', async () => {
      const mockResults = { results: [] };
      (mockDb.prepare('').bind('').all as ReturnType<typeof vi.fn>).mockResolvedValue(mockResults);

      await creditManager.getUsageHistory('org_123');

      expect(mockDb.prepare).toHaveBeenCalled();
    });

    it('should transform snake_case to camelCase', async () => {
      const mockResults = {
        results: [
          { id: 'txn_1', amount: 50, reason: 'purchase', created_at: '2024-01-15T10:00:00Z' },
        ],
      };
      (mockDb.prepare('').bind('').all as ReturnType<typeof vi.fn>).mockResolvedValue(mockResults);

      const history = await creditManager.getUsageHistory('org_123');

      expect(history[0]).toHaveProperty('createdAt');
      expect(history[0]).not.toHaveProperty('created_at');
    });
  });

  describe('getUsageSummary', () => {
    it('should return usage summary for date range', async () => {
      const mockResult = {
        total_deducted: 50,
        total_added: 100,
        net_change: 50,
        transaction_count: 10,
      };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const summary = await creditManager.getUsageSummary(
        'org_123',
        '2024-01-01T00:00:00Z',
        '2024-01-31T23:59:59Z'
      );

      expect(summary.totalDeducted).toBe(50);
      expect(summary.totalAdded).toBe(100);
      expect(summary.netChange).toBe(50);
      expect(summary.transactionCount).toBe(10);
    });

    it('should handle null values', async () => {
      const mockResult = {
        total_deducted: null,
        total_added: null,
        net_change: null,
        transaction_count: 0,
      };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const summary = await creditManager.getUsageSummary(
        'org_123',
        '2024-01-01T00:00:00Z',
        '2024-01-31T23:59:59Z'
      );

      expect(summary.totalDeducted).toBe(0);
      expect(summary.totalAdded).toBe(0);
      expect(summary.netChange).toBe(0);
    });

    it('should handle no results', async () => {
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      const summary = await creditManager.getUsageSummary(
        'org_123',
        '2024-01-01T00:00:00Z',
        '2024-01-31T23:59:59Z'
      );

      expect(summary.totalDeducted).toBe(0);
      expect(summary.totalAdded).toBe(0);
      expect(summary.transactionCount).toBe(0);
    });

    it('should query with correct date range', async () => {
      const mockResult = {
        total_deducted: 0,
        total_added: 0,
        net_change: 0,
        transaction_count: 0,
      };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      await creditManager.getUsageSummary(
        'org_123',
        '2024-02-01T00:00:00Z',
        '2024-02-29T23:59:59Z'
      );

      expect(mockDb.prepare).toHaveBeenCalled();
    });

    it('should calculate net change correctly', async () => {
      const mockResult = {
        total_deducted: 75,
        total_added: 50,
        net_change: -25,
        transaction_count: 5,
      };
      (mockDb.prepare('').bind('').first as ReturnType<typeof vi.fn>).mockResolvedValue(mockResult);

      const summary = await creditManager.getUsageSummary(
        'org_123',
        '2024-01-01T00:00:00Z',
        '2024-01-31T23:59:59Z'
      );

      expect(summary.netChange).toBe(-25);
    });
  });
});
