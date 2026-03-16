'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { getAccessToken } from '../../lib/supabase';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

const CARD_CLASS =
  'bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6';
const GRID_CLASS = 'grid grid-cols-1 md:grid-cols-2 gap-6';
const DAILY_LIMIT_USD = 50;
const MONTHLY_LIMIT_USD = 500;
const ESTIMATED_COST_PER_PAGE_USD = 0.01;

const COST_OVERVIEW_ENDPOINTS = [
  '/api/v1/organic-viral/apify/cost-overview',
  '/api/v1/organic-viral/apify/costs',
  '/api/v1/organic-viral/apify/budget',
  '/api/v1/organic-viral/apify/dashboard/costs',
];

const SYSTEM_HEALTH_ENDPOINTS = [
  '/api/v1/organic-viral/apify/system-health',
  '/api/v1/organic-viral/apify/system',
  '/api/v1/organic-viral/apify/status',
];

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  error?: string;
  message?: string;
}

interface MonitoredPage {
  id: string;
  pageUrl: string;
  pageName: string | null;
  followerCount: number | null;
  status: string;
  lastScanAt: string | null;
}

interface ScanRun {
  id: string;
  status?: string;
  pagesScanned?: number;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string;
}

interface PendingQueueJob {
  id: string;
}

interface CostRun {
  id: string;
  costUsd: number;
  status: string;
  timestamp: string;
}

interface CostOverview {
  dailySpend: number;
  dailyLimit: number;
  monthlySpend: number;
  monthlyLimit: number;
  recentRuns: CostRun[];
}

interface PageHealth {
  active: number;
  paused: number;
  dead: number;
}

interface ScheduleRow {
  tier: string;
  pages: number;
  interval: string;
  nextScrape: string;
  estCost: number;
}

interface ScrapeSchedule {
  rows: ScheduleRow[];
  totalDue: number;
}

interface RetentionStats {
  totalPosts: number | null;
  postsOlderThan180d: number | null;
  stagingProcessed: number | null;
  costTrackerRecords: number | null;
}

interface SystemHealth {
  dlqCount: number | null;
  stagingQueuePending: number;
  retention: RetentionStats | null;
  lastSuccessfulScan: string | null;
  serviceStatus: string | null;
}

interface SectionState<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
}

function createInitialState<T>(): SectionState<T> {
  return {
    data: null,
    loading: true,
    refreshing: false,
    error: null,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function unwrapData<T>(payload: unknown): T {
  const record = asRecord(payload);
  if (typeof record.success === 'boolean' && 'data' in record) {
    return record.data as T;
  }

  return payload as T;
}

function readErrorMessage(payload: unknown, status: number): string {
  const record = asRecord(payload);
  return readString(record.error) || readString(record.message) || `Request failed (${status})`;
}

async function authorizedFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers: HeadersInit = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }

  return fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });
}

async function fetchJsonFromCandidates<T>(
  endpoints: string[],
  options: RequestInit = {}
): Promise<T> {
  let lastError = 'Request failed';

  for (const endpoint of endpoints) {
    try {
      const response = await authorizedFetch(endpoint, options);
      const contentType = response.headers.get('content-type') ?? '';
      const payload = contentType.includes('application/json') ? await response.json() : null;

      if (!response.ok) {
        lastError = readErrorMessage(payload, response.status);
        continue;
      }

      return unwrapData<T>(payload);
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Network request failed';
    }
  }

  throw new Error(lastError);
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value < 10 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCompactNumber(value: number | null): string {
  if (value === null) {
    return '—';
  }

  return new Intl.NumberFormat('en-US', {
    notation: value >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(value);
}

function formatTimestamp(value: string | null): string {
  if (!value) {
    return '—';
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

function formatInterval(days: number): string {
  if (days === 1) {
    return 'Daily';
  }

  return `Every ${days} days`;
}

function getTierDetails(followerCount: number | null): {
  tier: 1 | 2 | 3 | 4;
  intervalDays: number;
} {
  const count = typeof followerCount === 'number' && Number.isFinite(followerCount)
    ? followerCount
    : 0;

  if (count > 100_000) {
    return { tier: 1, intervalDays: 1 };
  }

  if (count >= 10_000) {
    return { tier: 2, intervalDays: 2 };
  }

  if (count >= 1_000) {
    return { tier: 3, intervalDays: 3 };
  }

  return { tier: 4, intervalDays: 7 };
}

function getMsUntilDue(page: MonitoredPage): number {
  const { intervalDays } = getTierDetails(page.followerCount);

  if (!page.lastScanAt) {
    return 0;
  }

  const lastScanAtMs = Date.parse(page.lastScanAt);
  if (Number.isNaN(lastScanAtMs)) {
    return 0;
  }

  const nextDueAtMs = lastScanAtMs + intervalDays * 24 * 60 * 60 * 1000;
  return Math.max(0, nextDueAtMs - Date.now());
}

function formatNextScrape(msUntilDue: number | null): string {
  if (msUntilDue === null) {
    return 'n/a';
  }

  if (msUntilDue <= 0) {
    return 'Due now';
  }

  const totalHours = Math.ceil(msUntilDue / (60 * 60 * 1000));
  if (totalHours < 24) {
    return `${totalHours}h`;
  }

  const totalDays = Math.ceil(msUntilDue / (24 * 60 * 60 * 1000));
  return `${totalDays}d`;
}

function getProgressColor(percentage: number): string {
  if (percentage > 80) {
    return 'bg-red-500';
  }

  if (percentage >= 50) {
    return 'bg-yellow-500';
  }

  return 'bg-green-500';
}

function getStatusBadgeClass(status: string): string {
  const normalized = status.toLowerCase();

  if (normalized === 'active' || normalized === 'succeeded' || normalized === 'completed') {
    return 'inline-flex rounded-full px-2.5 py-0.5 text-xs bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300';
  }

  if (normalized === 'paused' || normalized === 'running' || normalized === 'queued') {
    return 'inline-flex rounded-full px-2.5 py-0.5 text-xs bg-yellow-100 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300';
  }

  return 'inline-flex rounded-full px-2.5 py-0.5 text-xs bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300';
}

function buildCostOverviewFromScans(scans: ScanRun[]): CostOverview {
  const sortedRuns = [...scans]
    .sort((left, right) => {
      const leftTimestamp = Date.parse(left.completedAt || left.startedAt || left.createdAt || '') || 0;
      const rightTimestamp = Date.parse(right.completedAt || right.startedAt || right.createdAt || '') || 0;
      return rightTimestamp - leftTimestamp;
    })
    .map((scan) => {
      const pagesScanned = readNumber(scan.pagesScanned) ?? 0;
      return {
        id: scan.id,
        costUsd: Number((pagesScanned * ESTIMATED_COST_PER_PAGE_USD).toFixed(2)),
        status: scan.status || 'unknown',
        timestamp: scan.completedAt || scan.startedAt || scan.createdAt || '',
      };
    });
  const recentRuns = sortedRuns.slice(0, 5);

  const now = new Date();
  const currentDay = now.toISOString().slice(0, 10);
  const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  let dailySpend = 0;
  let monthlySpend = 0;

  for (const run of sortedRuns) {
    const parsed = Date.parse(run.timestamp);
    if (Number.isNaN(parsed)) {
      continue;
    }

    const date = new Date(parsed);
    if (date.toISOString().slice(0, 10) === currentDay) {
      dailySpend += run.costUsd;
    }
    if (`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}` === currentMonth) {
      monthlySpend += run.costUsd;
    }
  }

  return {
    dailySpend: Number(dailySpend.toFixed(2)),
    dailyLimit: DAILY_LIMIT_USD,
    monthlySpend: Number(monthlySpend.toFixed(2)),
    monthlyLimit: MONTHLY_LIMIT_USD,
    recentRuns,
  };
}

function normalizeCostOverview(payload: unknown): CostOverview | null {
  const root = asRecord(payload);
  const budget = asRecord(root.budget);
  const overview = asRecord(root.overview);

  const dailySpend = readNumber(root.dailySpend)
    ?? readNumber(root.daily_spend)
    ?? readNumber(budget.dailySpend)
    ?? readNumber(overview.dailySpend);
  const dailyLimit = readNumber(root.dailyLimit)
    ?? readNumber(root.daily_limit)
    ?? readNumber(budget.dailyLimit)
    ?? readNumber(overview.dailyLimit)
    ?? DAILY_LIMIT_USD;
  const monthlySpend = readNumber(root.monthlySpend)
    ?? readNumber(root.monthly_spend)
    ?? readNumber(budget.monthlySpend)
    ?? readNumber(overview.monthlySpend);
  const monthlyLimit = readNumber(root.monthlyLimit)
    ?? readNumber(root.monthly_limit)
    ?? readNumber(budget.monthlyLimit)
    ?? readNumber(overview.monthlyLimit)
    ?? MONTHLY_LIMIT_USD;

  const runsSource = asArray(root.recentRuns).length > 0
    ? asArray(root.recentRuns)
    : asArray(root.runs).length > 0
      ? asArray(root.runs)
      : asArray(root.runHistory);

  const recentRuns = runsSource.slice(0, 5).map((entry, index) => {
    const record = asRecord(entry);
    return {
      id: readString(record.id) || readString(record.runId) || `run-${index}`,
      costUsd: readNumber(record.costUsd)
        ?? readNumber(record.cost_usd)
        ?? readNumber(record.cost)
        ?? 0,
      status: readString(record.status) || 'unknown',
      timestamp: readString(record.completedAt)
        || readString(record.completed_at)
        || readString(record.startedAt)
        || readString(record.started_at)
        || readString(record.createdAt)
        || readString(record.created_at)
        || '',
    };
  });

  if (dailySpend === null || monthlySpend === null) {
    return null;
  }

  return {
    dailySpend,
    dailyLimit,
    monthlySpend,
    monthlyLimit,
    recentRuns,
  };
}

function derivePageHealth(pages: MonitoredPage[]): PageHealth {
  return pages.reduce<PageHealth>(
    (accumulator, page) => {
      const status = page.status.toLowerCase();

      if (status === 'paused') {
        accumulator.paused += 1;
      } else if (status === 'dead' || status === 'error' || status === 'limited_access') {
        accumulator.dead += 1;
      } else {
        accumulator.active += 1;
      }

      return accumulator;
    },
    { active: 0, paused: 0, dead: 0 }
  );
}

function deriveScrapeSchedule(pages: MonitoredPage[]): ScrapeSchedule {
  const rows = [
    { tier: 'Tier 1', pages: 0, interval: formatInterval(1), nextMs: null as number | null, due: 0 },
    { tier: 'Tier 2', pages: 0, interval: formatInterval(2), nextMs: null as number | null, due: 0 },
    { tier: 'Tier 3', pages: 0, interval: formatInterval(3), nextMs: null as number | null, due: 0 },
    { tier: 'Tier 4', pages: 0, interval: formatInterval(7), nextMs: null as number | null, due: 0 },
  ];

  for (const page of pages) {
    if (page.status.toLowerCase() !== 'active') {
      continue;
    }

    const { tier } = getTierDetails(page.followerCount);
    const row = rows[tier - 1];
    const msUntilDue = getMsUntilDue(page);

    row.pages += 1;
    row.due += msUntilDue === 0 ? 1 : 0;
    row.nextMs = row.nextMs === null ? msUntilDue : Math.min(row.nextMs, msUntilDue);
  }

  return {
    rows: rows.map((row) => ({
      tier: row.tier,
      pages: row.pages,
      interval: row.interval,
      nextScrape: formatNextScrape(row.nextMs),
      estCost: Number((row.due * ESTIMATED_COST_PER_PAGE_USD).toFixed(2)),
    })),
    totalDue: rows.reduce((total, row) => total + row.due, 0),
  };
}

function extractRetentionStats(payload: unknown): RetentionStats | null {
  const root = asRecord(payload);
  const retention = asRecord(root.retention);
  const stats = asRecord(root.retentionStats);
  const candidate = Object.keys(retention).length > 0 ? retention : stats;

  if (Object.keys(candidate).length === 0) {
    return null;
  }

  return {
    totalPosts: readNumber(candidate.totalPosts) ?? readNumber(candidate.total_posts),
    postsOlderThan180d: readNumber(candidate.postsOlderThan180d) ?? readNumber(candidate.posts_older_than_180d),
    stagingProcessed: readNumber(candidate.stagingProcessed) ?? readNumber(candidate.staging_processed),
    costTrackerRecords: readNumber(candidate.costTrackerRecords) ?? readNumber(candidate.cost_tracker_records),
  };
}

function SectionShell({
  title,
  onRefresh,
  refreshing,
  children,
  actions,
}: {
  title: string;
  onRefresh: () => void;
  refreshing: boolean;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className={CARD_CLASS}>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-sm text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
            aria-label={`Refresh ${title}`}
            title={`Refresh ${title}`}
          >
            <span className={refreshing ? 'animate-spin' : ''}>🔄</span>
          </button>
        </div>
      </div>
      {children}
    </section>
  );
}

function CardSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-6 w-1/3 rounded bg-gray-200 dark:bg-gray-700" />
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="space-y-2">
          <div className="h-4 rounded bg-gray-200 dark:bg-gray-700" />
          <div className="h-4 w-2/3 rounded bg-gray-100 dark:bg-gray-600" />
        </div>
      ))}
    </div>
  );
}

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
      <p className="mb-3">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-red-700"
      >
        Retry
      </button>
    </div>
  );
}

function UsageProgress({
  label,
  spend,
  limit,
}: {
  label: string;
  spend: number;
  limit: number;
}) {
  const percentage = limit > 0 ? Math.min(100, (spend / limit) * 100) : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-gray-700 dark:text-gray-200">{label}</span>
        <span className="text-gray-500 dark:text-gray-400">
          {formatCurrency(spend)} / {formatCurrency(limit)}
        </span>
      </div>
      <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700">
        <div
          className={`h-2 rounded-full transition-all ${getProgressColor(percentage)}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export default function ApifyDashboard() {
  const [costState, setCostState] = useState<SectionState<CostOverview>>(createInitialState);
  const [pageHealthState, setPageHealthState] = useState<SectionState<PageHealth>>(createInitialState);
  const [scheduleState, setScheduleState] = useState<SectionState<ScrapeSchedule>>(createInitialState);
  const [systemHealthState, setSystemHealthState] = useState<SectionState<SystemHealth>>(createInitialState);
  const [refreshAllPending, setRefreshAllPending] = useState(false);
  const [refreshAllMessage, setRefreshAllMessage] = useState<string | null>(null);

  const loadCostOverview = useCallback(async (isRefresh = false) => {
    setCostState((current) => ({
      ...current,
      loading: current.data === null && !isRefresh,
      refreshing: isRefresh,
      error: null,
    }));

    try {
      let nextData: CostOverview | null = null;

      try {
        const costPayload = await fetchJsonFromCandidates<unknown>(COST_OVERVIEW_ENDPOINTS);
        nextData = normalizeCostOverview(costPayload);
      } catch {
        nextData = null;
      }

      if (!nextData) {
        const scans = await fetchJsonFromCandidates<ScanRun[]>(['/api/v1/organic-viral/scans']);
        nextData = buildCostOverviewFromScans(scans);
      }

      setCostState({
        data: nextData,
        loading: false,
        refreshing: false,
        error: null,
      });
    } catch (error) {
      setCostState((current) => ({
        ...current,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error.message : 'Failed to load cost overview',
      }));
    }
  }, []);

  const loadPageHealth = useCallback(async (isRefresh = false) => {
    setPageHealthState((current) => ({
      ...current,
      loading: current.data === null && !isRefresh,
      refreshing: isRefresh,
      error: null,
    }));

    try {
      const pages = await fetchJsonFromCandidates<MonitoredPage[]>(['/api/v1/organic-viral/pages']);
      setPageHealthState({
        data: derivePageHealth(pages),
        loading: false,
        refreshing: false,
        error: null,
      });
    } catch (error) {
      setPageHealthState((current) => ({
        ...current,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error.message : 'Failed to load page health',
      }));
    }
  }, []);

  const loadSchedule = useCallback(async (isRefresh = false) => {
    setScheduleState((current) => ({
      ...current,
      loading: current.data === null && !isRefresh,
      refreshing: isRefresh,
      error: null,
    }));

    try {
      const pages = await fetchJsonFromCandidates<MonitoredPage[]>(['/api/v1/organic-viral/pages']);
      setScheduleState({
        data: deriveScrapeSchedule(pages),
        loading: false,
        refreshing: false,
        error: null,
      });
    } catch (error) {
      setScheduleState((current) => ({
        ...current,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error.message : 'Failed to load scrape schedule',
      }));
    }
  }, []);

  const loadSystemHealth = useCallback(async (isRefresh = false) => {
    setSystemHealthState((current) => ({
      ...current,
      loading: current.data === null && !isRefresh,
      refreshing: isRefresh,
      error: null,
    }));

    const [queueResult, pagesResult, healthResult, systemResult] = await Promise.allSettled([
      fetchJsonFromCandidates<PendingQueueJob[]>(['/api/v1/organic-viral/scan-queue/pending?limit=100']),
      fetchJsonFromCandidates<MonitoredPage[]>(['/api/v1/organic-viral/pages']),
      fetchJsonFromCandidates<unknown>(['/api/v1/organic-viral/health']),
      fetchJsonFromCandidates<unknown>(SYSTEM_HEALTH_ENDPOINTS),
    ]);

    const queueJobs = queueResult.status === 'fulfilled' ? queueResult.value : null;
    const pages = pagesResult.status === 'fulfilled' ? pagesResult.value : null;
    const healthPayload = healthResult.status === 'fulfilled' ? asRecord(healthResult.value) : {};
    const systemPayload = systemResult.status === 'fulfilled' ? asRecord(systemResult.value) : {};

    const hasAnyData = queueJobs !== null || pages !== null || Object.keys(healthPayload).length > 0 || Object.keys(systemPayload).length > 0;

    if (!hasAnyData) {
      setSystemHealthState((current) => ({
        ...current,
        loading: false,
        refreshing: false,
        error: 'Failed to load system health',
      }));
      return;
    }

    const directDlq = readNumber(systemPayload.dlqCount)
      ?? readNumber(systemPayload.dlq_count)
      ?? readNumber(asRecord(systemPayload.dlq).total);

    const lastSuccessfulScan = pages
      ? pages
          .map((page) => page.lastScanAt)
          .filter((value): value is string => Boolean(value))
          .sort((left, right) => (Date.parse(right) || 0) - (Date.parse(left) || 0))[0] || null
      : readString(systemPayload.lastSuccessfulScan)
        || readString(systemPayload.last_successful_scan)
        || null;

    setSystemHealthState({
      data: {
        dlqCount: directDlq,
        stagingQueuePending: queueJobs?.length
          ?? readNumber(systemPayload.stagingQueuePending)
          ?? readNumber(systemPayload.staging_queue_pending)
          ?? 0,
        retention: extractRetentionStats(systemPayload),
        lastSuccessfulScan,
        serviceStatus: readString(healthPayload.status)
          || readString(systemPayload.status)
          || readString(systemPayload.serviceStatus),
      },
      loading: false,
      refreshing: false,
      error: null,
    });
  }, []);

  const handleRefreshAll = useCallback(async () => {
    setRefreshAllPending(true);
    setRefreshAllMessage(null);

    try {
      const response = await authorizedFetch('/api/v1/organic-viral/pages/refresh-all', {
        method: 'POST',
      });
      const contentType = response.headers.get('content-type') ?? '';
      const payload = contentType.includes('application/json') ? await response.json() : null;

      if (!response.ok) {
        throw new Error(readErrorMessage(payload, response.status));
      }

      const data = unwrapData<Record<string, unknown> | null>(payload);
      setRefreshAllMessage(readString(asRecord(data).message) || 'Metadata refresh queued for active pages.');
      void loadPageHealth(true);
    } catch (error) {
      setRefreshAllMessage(error instanceof Error ? error.message : 'Failed to refresh pages.');
    } finally {
      setRefreshAllPending(false);
    }
  }, [loadPageHealth]);

  useEffect(() => {
    void Promise.all([
      loadCostOverview(),
      loadPageHealth(),
      loadSchedule(),
      loadSystemHealth(),
    ]);
  }, [loadCostOverview, loadPageHealth, loadSchedule, loadSystemHealth]);

  const costData = costState.data;
  const pageHealth = pageHealthState.data;
  const schedule = scheduleState.data;
  const systemHealth = systemHealthState.data;

  return (
    <div className={GRID_CLASS}>
      <SectionShell
        title="Cost Overview"
        onRefresh={() => void loadCostOverview(true)}
        refreshing={costState.refreshing}
      >
        {costState.loading && !costData ? (
          <CardSkeleton />
        ) : costState.error && !costData ? (
          <SectionError message={costState.error} onRetry={() => void loadCostOverview(true)} />
        ) : costData ? (
          <div className="space-y-6">
            <UsageProgress
              label="Daily spend"
              spend={costData.dailySpend}
              limit={costData.dailyLimit}
            />
            <UsageProgress
              label="Monthly spend"
              spend={costData.monthlySpend}
              limit={costData.monthlyLimit}
            />
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Recent runs</h3>
                <span className="text-xs text-gray-500 dark:text-gray-400">Last 5</span>
              </div>
              <div className="space-y-3">
                {costData.recentRuns.length > 0 ? (
                  costData.recentRuns.map((run) => (
                    <div
                      key={run.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-3 dark:border-gray-700"
                    >
                      <div>
                        <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                          {formatCurrency(run.costUsd)}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">
                          {formatTimestamp(run.timestamp)}
                        </div>
                      </div>
                      <span className={getStatusBadgeClass(run.status)}>{run.status}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gray-500 dark:text-gray-400">No recent runs available.</p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </SectionShell>

      <SectionShell
        title="Page Health"
        onRefresh={() => void loadPageHealth(true)}
        refreshing={pageHealthState.refreshing}
        actions={(
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={refreshAllPending}
            className="inline-flex items-center rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {refreshAllPending ? 'Refreshing...' : 'Refresh All'}
          </button>
        )}
      >
        {pageHealthState.loading && !pageHealth ? (
          <CardSkeleton rows={4} />
        ) : pageHealthState.error && !pageHealth ? (
          <SectionError message={pageHealthState.error} onRetry={() => void loadPageHealth(true)} />
        ) : pageHealth ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: 'Active', value: pageHealth.active, className: 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300' },
                { label: 'Paused', value: pageHealth.paused, className: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300' },
                { label: 'Dead', value: pageHealth.dead, className: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-gray-100 p-4 text-center dark:border-gray-700">
                  <div className="text-3xl font-semibold text-gray-900 dark:text-gray-100">{item.value}</div>
                  <div className="mt-2">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs ${item.className}`}>
                      {item.label}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {refreshAllMessage ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">{refreshAllMessage}</p>
            ) : null}
          </div>
        ) : null}
      </SectionShell>

      <SectionShell
        title="Scrape Schedule"
        onRefresh={() => void loadSchedule(true)}
        refreshing={scheduleState.refreshing}
      >
        {scheduleState.loading && !schedule ? (
          <CardSkeleton rows={6} />
        ) : scheduleState.error && !schedule ? (
          <SectionError message={scheduleState.error} onRetry={() => void loadSchedule(true)} />
        ) : schedule ? (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 dark:border-gray-700 dark:text-gray-400">
                    <th className="pb-3 font-medium">Tier</th>
                    <th className="pb-3 font-medium">Pages</th>
                    <th className="pb-3 font-medium">Interval</th>
                    <th className="pb-3 font-medium">Next Scrape</th>
                    <th className="pb-3 font-medium">Est. Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.rows.map((row) => (
                    <tr key={row.tier} className="border-b border-gray-100 last:border-b-0 dark:border-gray-700/60">
                      <td className="py-3 font-medium text-gray-900 dark:text-gray-100">{row.tier}</td>
                      <td className="py-3 text-gray-600 dark:text-gray-300">{row.pages}</td>
                      <td className="py-3 text-gray-600 dark:text-gray-300">{row.interval}</td>
                      <td className="py-3 text-gray-600 dark:text-gray-300">{row.nextScrape}</td>
                      <td className="py-3 text-gray-600 dark:text-gray-300">{formatCurrency(row.estCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-700 dark:bg-gray-900/50 dark:text-gray-200">
              Total due for scrape: <span className="font-semibold">{schedule.totalDue}</span>
            </div>
          </div>
        ) : null}
      </SectionShell>

      <SectionShell
        title="System Health"
        onRefresh={() => void loadSystemHealth(true)}
        refreshing={systemHealthState.refreshing}
      >
        {systemHealthState.loading && !systemHealth ? (
          <CardSkeleton rows={5} />
        ) : systemHealthState.error && !systemHealth ? (
          <SectionError message={systemHealthState.error} onRetry={() => void loadSystemHealth(true)} />
        ) : systemHealth ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-gray-100 p-4 dark:border-gray-700">
                <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">DLQ count</div>
                <div className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">
                  {formatCompactNumber(systemHealth.dlqCount)}
                </div>
                {typeof systemHealth.dlqCount === 'number' && systemHealth.dlqCount > 0 ? (
                  <p className="mt-2 text-xs text-red-600 dark:text-red-400">Warnings present in dead-letter queue.</p>
                ) : null}
              </div>
              <div className="rounded-lg border border-gray-100 p-4 dark:border-gray-700">
                <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Staging queue</div>
                <div className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">
                  {systemHealth.stagingQueuePending}
                </div>
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Pending jobs waiting for processing.</p>
              </div>
            </div>

            <div className="rounded-lg border border-gray-100 p-4 dark:border-gray-700">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">Data retention</div>
                {systemHealth.serviceStatus ? (
                  <span className={getStatusBadgeClass(systemHealth.serviceStatus)}>
                    {systemHealth.serviceStatus}
                  </span>
                ) : null}
              </div>
              {systemHealth.retention ? (
                <div className="grid grid-cols-2 gap-3 text-sm text-gray-600 dark:text-gray-300">
                  <div>Total posts: {formatCompactNumber(systemHealth.retention.totalPosts)}</div>
                  <div>Older than 180d: {formatCompactNumber(systemHealth.retention.postsOlderThan180d)}</div>
                  <div>Processed staging: {formatCompactNumber(systemHealth.retention.stagingProcessed)}</div>
                  <div>Cost tracker rows: {formatCompactNumber(systemHealth.retention.costTrackerRecords)}</div>
                </div>
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400">Retention stats unavailable.</p>
              )}
            </div>

            <div className="rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-700 dark:bg-gray-900/50 dark:text-gray-200">
              Last successful scan: <span className="font-semibold">{formatTimestamp(systemHealth.lastSuccessfulScan)}</span>
            </div>
          </div>
        ) : null}
      </SectionShell>
    </div>
  );
}
