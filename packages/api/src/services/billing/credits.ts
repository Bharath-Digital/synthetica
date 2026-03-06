/**
 * Credit Manager for Billing
 *
 * Manages session credits for organizations, including checking balance,
 * deducting credits for operations, and adding credits from purchases.
 */

import type { D1Database } from '@cloudflare/workers-types';

/**
 * Credit balance response
 */
export interface CreditBalance {
  /** Available credits */
  available: number;
  /** Organization's plan tier */
  planTier: string;
}

/**
 * Deduction result
 */
export interface DeductionResult {
  /** Remaining credits after deduction */
  remaining: number;
}

/**
 * Addition result
 */
export interface AdditionResult {
  /** New balance after addition */
  balance: number;
}

/**
 * Usage history entry
 */
export interface UsageEntry {
  /** Unique entry ID */
  id: string;
  /** Amount credited or debited (negative for deductions) */
  amount: number;
  /** Reason for the transaction */
  reason: string;
  /** Timestamp of the transaction */
  createdAt: string;
}

/**
 * Manages credits for organization billing
 */
export class CreditManager {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  /**
   * Check available credits for an organization
   *
   * @param orgId - Organization identifier
   * @returns Credit balance and plan tier
   */
  async checkCredits(orgId: string): Promise<CreditBalance> {
    const result = await this.db
      .prepare('SELECT session_credits, plan FROM organizations WHERE id = ?')
      .bind(orgId)
      .first<{ session_credits: number; plan: string }>();

    if (!result) {
      throw new Error(`Organization not found: ${orgId}`);
    }

    return {
      available: result.session_credits,
      planTier: result.plan,
    };
  }

  /**
   * Deduct credits from an organization
   *
   * @param orgId - Organization identifier
   * @param amount - Amount to deduct (positive number)
   * @param reason - Reason for deduction
   * @returns Remaining credits after deduction
   */
  async deductCredits(
    orgId: string,
    amount: number,
    reason: string
  ): Promise<DeductionResult> {
    if (amount <= 0) {
      throw new Error('Deduction amount must be positive');
    }

    // Check current balance
    const current = await this.checkCredits(orgId);

    if (current.available < amount) {
      throw new Error(
        `Insufficient credits. Available: ${current.available}, Required: ${amount}`
      );
    }

    const newBalance = current.available - amount;
    const now = new Date().toISOString();

    // Update balance and log transaction
    await this.db.batch([
      this.db
        .prepare(
          'UPDATE organizations SET session_credits = ?, updated_at = ? WHERE id = ?'
        )
        .bind(newBalance, now, orgId),
      this.db
        .prepare(
          'INSERT INTO credit_transactions (id, org_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(this.generateId(), orgId, -amount, reason, now),
    ]);

    return { remaining: newBalance };
  }

  /**
   * Add credits to an organization
   *
   * @param orgId - Organization identifier
   * @param amount - Amount to add (positive number)
   * @param reason - Reason for addition (e.g., 'purchase', 'promotional')
   * @returns New balance after addition
   */
  async addCredits(
    orgId: string,
    amount: number,
    reason: string
  ): Promise<AdditionResult> {
    if (amount <= 0) {
      throw new Error('Addition amount must be positive');
    }

    // Check current balance
    const current = await this.checkCredits(orgId);
    const newBalance = current.available + amount;
    const now = new Date().toISOString();

    // Update balance and log transaction
    await this.db.batch([
      this.db
        .prepare(
          'UPDATE organizations SET session_credits = ?, updated_at = ? WHERE id = ?'
        )
        .bind(newBalance, now, orgId),
      this.db
        .prepare(
          'INSERT INTO credit_transactions (id, org_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(this.generateId(), orgId, amount, reason, now),
    ]);

    return { balance: newBalance };
  }

  /**
   * Get usage history for an organization
   *
   * @param orgId - Organization identifier
   * @param limit - Maximum number of entries to return (default: 50)
   * @returns Array of usage history entries
   */
  async getUsageHistory(orgId: string, limit = 50): Promise<UsageEntry[]> {
    const results = await this.db
      .prepare(
        'SELECT id, amount, reason, created_at FROM credit_transactions WHERE org_id = ? ORDER BY created_at DESC LIMIT ?'
      )
      .bind(orgId, limit)
      .all<{
        id: string;
        amount: number;
        reason: string;
        created_at: string;
      }>();

    return results.results.map((row) => ({
      id: row.id,
      amount: row.amount,
      reason: row.reason,
      createdAt: row.created_at,
    }));
  }

  /**
   * Check if organization has sufficient credits for an operation
   *
   * @param orgId - Organization identifier
   * @param required - Required credits
   * @returns True if sufficient credits available
   */
  async hasSufficientCredits(orgId: string, required: number): Promise<boolean> {
    const balance = await this.checkCredits(orgId);
    return balance.available >= required;
  }

  /**
   * Get credit usage summary for a time period
   *
   * @param orgId - Organization identifier
   * @param startDate - Start of period (ISO string)
   * @param endDate - End of period (ISO string)
   * @returns Usage summary
   */
  async getUsageSummary(
    orgId: string,
    startDate: string,
    endDate: string
  ): Promise<{
    totalDeducted: number;
    totalAdded: number;
    netChange: number;
    transactionCount: number;
  }> {
    const result = await this.db
      .prepare(
        `SELECT
          SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_deducted,
          SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_added,
          SUM(amount) as net_change,
          COUNT(*) as transaction_count
        FROM credit_transactions
        WHERE org_id = ? AND created_at >= ? AND created_at <= ?`
      )
      .bind(orgId, startDate, endDate)
      .first<{
        total_deducted: number | null;
        total_added: number | null;
        net_change: number | null;
        transaction_count: number;
      }>();

    return {
      totalDeducted: result?.total_deducted ?? 0,
      totalAdded: result?.total_added ?? 0,
      netChange: result?.net_change ?? 0,
      transactionCount: result?.transaction_count ?? 0,
    };
  }

  /**
   * Generate a unique identifier for transactions
   */
  private generateId(): string {
    return `txn_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
}
