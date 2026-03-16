import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

import {
  checkBudget,
  ensureBudgetTrackerTable,
} from './budget-tracker.js';
import {
  FAILURE_THRESHOLD,
  REACTIVATION_DAYS,
} from './circuit-breaker.js';

type Sql = NeonQueryFunction<false, false>;

const SCAN_FAILURE_THRESHOLD_PERCENT = 30;
const BUDGET_THRESHOLD_RATIO = 0.8;
const DLQ_OVERFLOW_THRESHOLD = 10;
const RECENT_ALERT_WINDOW_HOURS = 24;
const MAX_RECENT_PAGE_ALERTS = 25;

interface SlackBlockField {
  type: 'mrkdwn';
  text: string;
}

interface SlackBlock {
  type: 'section';
  text: {
    type: 'mrkdwn';
    text: string;
  };
  fields?: SlackBlockField[];
}

interface SlackWebhookPayload {
  blocks: SlackBlock[];
}

interface OrgRow {
  org_id: string | null;
}

interface CountRow {
  total: number | string | null;
  failed: number | string | null;
}

interface DeadPageRow {
  id: string;
  page_name: string | null;
  page_url: string;
}

interface CircuitBreakerRow {
  id: string;
  page_name: string | null;
  error_count: number | string | null;
}

export interface SlackAlertField {
  title: string;
  value: string;
}

export interface SlackAlert {
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  fields?: SlackAlertField[];
}

export interface AlertCheckResult {
  alertsFired: string[];
  alertsSkipped: string[];
}

function createSql(neonUrl: string): Sql {
  if (!neonUrl.trim()) {
    throw new Error('Neon connection URL is required.');
  }

  return neon(neonUrl) as Sql;
}

function getSeverityEmoji(severity: SlackAlert['severity']): string {
  if (severity === 'critical') {
    return ':rotating_light:';
  }

  if (severity === 'warning') {
    return ':warning:';
  }

  return ':information_source:';
}

function hasSlackEmojiPrefix(value: string): boolean {
  return /^:[a-z0-9_+-]+:\s/.test(value);
}

function formatAlertText(alert: SlackAlert): string {
  const title = alert.title.trim();
  const message = alert.message.trim();
  const content = title && message
    ? `${title}: ${message}`
    : title || message;

  if (!content) {
    return getSeverityEmoji(alert.severity);
  }

  if (hasSlackEmojiPrefix(title) || hasSlackEmojiPrefix(message) || hasSlackEmojiPrefix(content)) {
    return content;
  }

  return `${getSeverityEmoji(alert.severity)} ${content}`;
}

function buildSlackPayload(alert: SlackAlert): SlackWebhookPayload {
  const fields = alert.fields
    ?.map((field) => {
      const title = field.title.trim();
      const value = field.value.trim();

      if (!title || !value) {
        return null;
      }

      return {
        type: 'mrkdwn' as const,
        text: `*${title}*\n${value}`,
      };
    })
    .filter((field): field is SlackBlockField => field !== null);

  const block: SlackBlock = {
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: formatAlertText(alert),
    },
  };

  if (fields && fields.length > 0) {
    block.fields = fields;
  }

  return {
    blocks: [block],
  };
}

function toNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function formatPercentage(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatAmount(value: number): string {
  if (!Number.isFinite(value)) {
    return '0.00';
  }

  return value.toFixed(2);
}

function pushAlertOutcome(
  result: AlertCheckResult,
  alertKey: string,
  triggered: boolean,
  delivered: boolean,
): void {
  if (!triggered) {
    result.alertsSkipped.push(alertKey);
    return;
  }

  if (delivered) {
    result.alertsFired.push(alertKey);
    return;
  }

  result.alertsSkipped.push(`${alertKey}:delivery_failed`);
}

async function getTrackedOrgIds(sql: Sql): Promise<string[]> {
  const rows = await sql(
    `
      SELECT DISTINCT org_id
      FROM (
        SELECT org_id FROM monitored_fb_pages
        UNION
        SELECT org_id FROM apify_cost_tracker
      ) orgs
      WHERE org_id IS NOT NULL
      ORDER BY org_id ASC
    `,
  ) as OrgRow[];

  return rows
    .map((row) => row.org_id?.trim() ?? '')
    .filter((orgId) => orgId.length > 0);
}

async function getScanFailureStats(
  sql: Sql,
  orgId: string,
): Promise<{ total: number; failed: number; failureRate: number }> {
  const rows = await sql(
    `
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (
          WHERE LOWER(COALESCE(status, '')) NOT IN ('succeeded', 'success')
        )::int AS failed
      FROM apify_cost_tracker
      WHERE org_id = $1
        AND completed_at IS NOT NULL
        AND completed_at >= DATE_TRUNC('day', NOW())
        AND completed_at < DATE_TRUNC('day', NOW()) + INTERVAL '1 day'
    `,
    [orgId],
  ) as CountRow[];

  const row = rows[0];
  const total = toNumber(row?.total);
  const failed = toNumber(row?.failed);
  const failureRate = total > 0 ? (failed / total) * 100 : 0;

  return {
    total,
    failed,
    failureRate,
  };
}

async function getRecentlyDeadPages(sql: Sql, orgId: string): Promise<DeadPageRow[]> {
  return (await sql(
    `
      SELECT id, page_name, page_url
      FROM monitored_fb_pages
      WHERE org_id = $1
        AND status = 'dead'
        AND updated_at >= NOW() - ($2::int * INTERVAL '1 hour')
      ORDER BY updated_at DESC, created_at DESC
      LIMIT $3
    `,
    [orgId, RECENT_ALERT_WINDOW_HOURS, MAX_RECENT_PAGE_ALERTS],
  )) as DeadPageRow[];
}

async function ensureCircuitBreakerMetadataColumn(sql: Sql): Promise<void> {
  await sql`
    ALTER TABLE monitored_fb_pages
    ADD COLUMN IF NOT EXISTS circuit_breaker_metadata JSONB NOT NULL DEFAULT '{}'::jsonb
  `;
}

async function getRecentlyPausedPages(
  sql: Sql,
  orgId: string,
): Promise<CircuitBreakerRow[]> {
  await ensureCircuitBreakerMetadataColumn(sql);

  return (await sql(
    `
      SELECT id, page_name, error_count
      FROM monitored_fb_pages
      WHERE org_id = $1
        AND status = 'paused'
        AND error_count >= $2
        AND COALESCE(
          NULLIF(circuit_breaker_metadata->>'pausedAt', '')::timestamptz,
          updated_at
        ) >= NOW() - ($3::int * INTERVAL '1 hour')
      ORDER BY updated_at DESC, created_at DESC
      LIMIT $4
    `,
    [orgId, FAILURE_THRESHOLD, RECENT_ALERT_WINDOW_HOURS, MAX_RECENT_PAGE_ALERTS],
  )) as CircuitBreakerRow[];
}

export async function sendSlackAlert(
  webhookUrl: string,
  alert: SlackAlert,
): Promise<boolean> {
  if (!webhookUrl.trim()) {
    return false;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(buildSlackPayload(alert)),
    });

    return response.ok;
  } catch (error) {
    console.error('[alerting] Failed to send Slack alert.', error);
    return false;
  }
}

export async function alertScanFailureRate(
  webhookUrl: string,
  stats: { total: number; failed: number; failureRate: number },
): Promise<boolean> {
  if (stats.total <= 0 || stats.failureRate <= SCAN_FAILURE_THRESHOLD_PERCENT) {
    return false;
  }

  return sendSlackAlert(webhookUrl, {
    severity: 'warning',
    title: ':warning: Apify Scan Alert',
    message: `${formatPercentage(stats.failureRate)}% failure rate (${stats.failed}/${stats.total} scans failed)`,
  });
}

export async function alertBudgetThreshold(
  webhookUrl: string,
  stats: {
    dailySpend: number;
    monthlySpend: number;
    dailyLimit: number;
    monthlyLimit: number;
  },
): Promise<boolean> {
  const monthlyRatio = stats.monthlyLimit > 0 ? stats.monthlySpend / stats.monthlyLimit : 0;
  if (monthlyRatio <= BUDGET_THRESHOLD_RATIO) {
    return false;
  }

  return sendSlackAlert(webhookUrl, {
    severity: 'warning',
    title: ':money_with_wings: Budget Alert',
    message: `${formatAmount(stats.monthlySpend)}/${formatAmount(stats.monthlyLimit)} (${formatPercentage(monthlyRatio * 100)}% of monthly limit)`,
  });
}

export async function alertPageDead(
  webhookUrl: string,
  pageName: string,
  pageUrl: string,
): Promise<boolean> {
  return sendSlackAlert(webhookUrl, {
    severity: 'critical',
    title: ':skull: Page Dead',
    message: `${pageName} (${pageUrl}) — removed from scrape rotation`,
  });
}

export async function alertCircuitBreakerTripped(
  webhookUrl: string,
  pageName: string,
  consecutiveFailures: number,
): Promise<boolean> {
  return sendSlackAlert(webhookUrl, {
    severity: 'warning',
    title: ':zap: Circuit Breaker',
    message: `${pageName} paused after ${consecutiveFailures} consecutive failures. Auto-retry in ${REACTIVATION_DAYS} days.`,
  });
}

export async function alertDLQOverflow(
  webhookUrl: string,
  count: number,
): Promise<boolean> {
  if (count <= DLQ_OVERFLOW_THRESHOLD) {
    return false;
  }

  return sendSlackAlert(webhookUrl, {
    severity: 'critical',
    title: ':rotating_light: DLQ Alert',
    message: `${count} failed items in dead letter queue. Manual review needed.`,
  });
}

export async function checkAndAlert(
  webhookUrl: string,
  neonUrl: string,
): Promise<AlertCheckResult> {
  const result: AlertCheckResult = {
    alertsFired: [],
    alertsSkipped: [],
  };

  if (!webhookUrl.trim() || !neonUrl.trim()) {
    return {
      alertsFired: [],
      alertsSkipped: [
        'scan_failure_rate:missing_configuration',
        'budget_threshold:missing_configuration',
        'page_dead:missing_configuration',
        'circuit_breaker_tripped:missing_configuration',
        'dlq_overflow:missing_configuration',
      ],
    };
  }

  try {
    const sql = createSql(neonUrl);
    await ensureBudgetTrackerTable(sql);

    const orgIds = await getTrackedOrgIds(sql);
    if (orgIds.length === 0) {
      result.alertsSkipped.push(
        'scan_failure_rate',
        'budget_threshold',
        'page_dead',
        'circuit_breaker_tripped',
        'dlq_overflow:unavailable',
      );
      return result;
    }

    for (const orgId of orgIds) {
      try {
        const scanStats = await getScanFailureStats(sql, orgId);
        const scanTriggered =
          scanStats.total > 0 && scanStats.failureRate > SCAN_FAILURE_THRESHOLD_PERCENT;
        const scanDelivered = scanTriggered
          ? await sendSlackAlert(webhookUrl, {
              severity: 'warning',
              title: ':warning: Apify Scan Alert',
              message: `${formatPercentage(scanStats.failureRate)}% failure rate (${scanStats.failed}/${scanStats.total} scans failed)`,
              fields: [{ title: 'Org', value: orgId }],
            })
          : false;
        pushAlertOutcome(result, `scan_failure_rate:${orgId}`, scanTriggered, scanDelivered);
      } catch (error) {
        console.error('[alerting] Failed scan failure rate check.', { orgId, error });
        result.alertsSkipped.push(`scan_failure_rate:${orgId}:error`);
      }

      try {
        const budgetStats = await checkBudget(sql, orgId);
        const monthlyRatio = budgetStats.monthlyLimit > 0
          ? budgetStats.monthlySpend / budgetStats.monthlyLimit
          : 0;
        const budgetTriggered = monthlyRatio > BUDGET_THRESHOLD_RATIO;
        const budgetDelivered = budgetTriggered
          ? await sendSlackAlert(webhookUrl, {
              severity: 'warning',
              title: ':money_with_wings: Budget Alert',
              message: `${formatAmount(budgetStats.monthlySpend)}/${formatAmount(budgetStats.monthlyLimit)} (${formatPercentage(monthlyRatio * 100)}% of monthly limit)`,
              fields: [
                { title: 'Org', value: orgId },
                { title: 'Daily Spend', value: formatAmount(budgetStats.dailySpend) },
                { title: 'Daily Limit', value: formatAmount(budgetStats.dailyLimit) },
              ],
            })
          : false;
        pushAlertOutcome(result, `budget_threshold:${orgId}`, budgetTriggered, budgetDelivered);
      } catch (error) {
        console.error('[alerting] Failed budget check.', { orgId, error });
        result.alertsSkipped.push(`budget_threshold:${orgId}:error`);
      }

      try {
        const deadPages = await getRecentlyDeadPages(sql, orgId);
        if (deadPages.length === 0) {
          result.alertsSkipped.push(`page_dead:${orgId}`);
        }

        for (const page of deadPages) {
          const pageName = page.page_name?.trim() || page.page_url;
          const delivered = await alertPageDead(webhookUrl, pageName, page.page_url);
          pushAlertOutcome(result, `page_dead:${orgId}:${page.id}`, true, delivered);
        }
      } catch (error) {
        console.error('[alerting] Failed dead page check.', { orgId, error });
        result.alertsSkipped.push(`page_dead:${orgId}:error`);
      }

      try {
        const pausedPages = await getRecentlyPausedPages(sql, orgId);
        if (pausedPages.length === 0) {
          result.alertsSkipped.push(`circuit_breaker_tripped:${orgId}`);
        }

        for (const page of pausedPages) {
          const pageName = page.page_name?.trim() || page.id;
          const delivered = await alertCircuitBreakerTripped(
            webhookUrl,
            pageName,
            toNumber(page.error_count),
          );
          pushAlertOutcome(
            result,
            `circuit_breaker_tripped:${orgId}:${page.id}`,
            true,
            delivered,
          );
        }
      } catch (error) {
        console.error('[alerting] Failed circuit breaker check.', { orgId, error });
        result.alertsSkipped.push(`circuit_breaker_tripped:${orgId}:error`);
      }
    }

    result.alertsSkipped.push('dlq_overflow:unavailable');
    return result;
  } catch (error) {
    console.error('[alerting] checkAndAlert failed.', error);
    return {
      alertsFired: [],
      alertsSkipped: [
        'scan_failure_rate:error',
        'budget_threshold:error',
        'page_dead:error',
        'circuit_breaker_tripped:error',
        'dlq_overflow:unavailable',
      ],
    };
  }
}
