import { getAccessToken } from './supabase';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

type JsonValue = Record<string, unknown> | unknown[] | null;

export interface RecentRun {
  id: string;
  actorId: string;
  costUsd: number;
  itemsScraped: number;
  status: string;
  startedAt: string;
}

export interface CostSummary {
  dailySpend: number;
  monthlySpend: number;
  dailyLimit: number;
  monthlyLimit: number;
  recentRuns: RecentRun[];
}

export interface ApifyHealthStats {
  active: number;
  paused: number;
  dead: number;
  totalErrors: number;
}

export interface TierInfo {
  count: number;
  nextScrapeIn: string;
}

export interface ScrapeSummary {
  byTier: Record<string, TierInfo>;
  totalPages: number;
  dueScrape: number;
  costEstimate: number;
}

export interface RetentionStats {
  totalPosts: number;
  postsOlderThan180d: number;
  stagingPending: number;
  stagingProcessed: number;
  costTrackerRecords: number;
}

export interface DLQStats {
  total: number;
  byType: Record<string, number>;
  oldestEntry: string | null;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Network request failed';
}

async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  try {
    const token = await getAccessToken();
    const headers: HeadersInit = {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    };

    if (token) {
      (headers as Record<string, string>).Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
    });

    const contentType = response.headers.get('content-type') ?? '';
    const data = contentType.includes('application/json')
      ? ((await response.json()) as JsonValue)
      : null;

    if (!response.ok) {
      const record =
        data !== null && typeof data === 'object' && !Array.isArray(data)
          ? (data as Record<string, unknown>)
          : {};

      throw new Error(
        (typeof record.error === 'string' && record.error) ||
          (typeof record.message === 'string' && record.message) ||
          `HTTP error ${response.status}`
      );
    }

    if (
      data !== null &&
      typeof data === 'object' &&
      !Array.isArray(data) &&
      'success' in data &&
      typeof data.success === 'boolean'
    ) {
      const record = data as
        | { success: true; data: T }
        | { success: false; error?: string; message?: string };

      if (!record.success) {
        throw new Error(record.error || record.message || 'Request failed');
      }

      return record.data;
    }

    return data as T;
  } catch (error) {
    throw new Error(getErrorMessage(error));
  }
}

export async function fetchApifyCostSummary(): Promise<CostSummary> {
  return apiFetch<CostSummary>('/api/v1/organic-viral/apify/cost/summary');
}

export async function fetchApifyHealth(): Promise<ApifyHealthStats> {
  return apiFetch<ApifyHealthStats>('/api/v1/organic-viral/apify/health');
}

export async function fetchScrapeSummary(): Promise<ScrapeSummary> {
  return apiFetch<ScrapeSummary>('/api/v1/organic-viral/apify/scrape-summary');
}

export async function fetchRetentionStats(): Promise<RetentionStats> {
  return apiFetch<RetentionStats>('/api/v1/organic-viral/apify/retention');
}

export async function fetchDLQStats(): Promise<DLQStats> {
  return apiFetch<DLQStats>('/api/v1/organic-viral/apify/dlq');
}

export async function refreshPageMetadata(pageId: string): Promise<{ runId: string }> {
  return apiFetch<{ runId: string }>(
    `/api/v1/organic-viral/pages/${encodeURIComponent(pageId)}/refresh-metadata`,
    {
      method: 'POST',
    }
  );
}

export async function refreshAllPages(): Promise<{
  batches: number;
  totalPages: number;
  runIds: string[];
}> {
  return apiFetch<{
    batches: number;
    totalPages: number;
    runIds: string[];
  }>('/api/v1/organic-viral/pages/refresh-all', {
    method: 'POST',
  });
}

export async function retryDLQEntry(key: string): Promise<void> {
  await apiFetch<void>(`/api/v1/organic-viral/apify/dlq/${encodeURIComponent(key)}/retry`, {
    method: 'POST',
  });
}

export async function reactivatePage(pageId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/organic-viral/pages/${encodeURIComponent(pageId)}/reactivate`, {
    method: 'POST',
  });
}
