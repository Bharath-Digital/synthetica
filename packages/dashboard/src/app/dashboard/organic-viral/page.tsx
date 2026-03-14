'use client';

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  addMonitoredPage,
  deleteMonitoredPage,
  fetchMonitoredPages,
  fetchOptimalTiming,
  fetchViralHighlights,
  fetchViralPosts,
  ingestPostUrls,
  ingestScreenshot,
  triggerScan,
  type IngestResult,
  type ScreenshotIngestResult,
  type OrganicViralHighlight,
  type OrganicViralMonitoredPage,
  type OrganicViralPost,
  type OrganicViralTimingSnapshot,
} from '../../../lib/api';
import {
  findGoldenWindowMatch,
  getHeatmapMaxVelocity,
  normalizeTimingSnapshot,
} from '../../../lib/organic-viral-timing';
import { getAccessToken } from '../../../lib/supabase';
import CrawlStatus from '../../../components/organic-viral/CrawlStatus';

type TabKey = 'pages' | 'posts' | 'week' | 'timing' | 'crawl';

type RecordLike = Record<string, unknown>;

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

interface NormalizedPage {
  id: string;
  pageUrl: string;
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
  lastScanAt: string | null;
  status: string | null;
}

interface NormalizedPost {
  id: string;
  pageId: string | null;
  postUrl: string | null;
  caption: string | null;
  postType: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viralScore: number;
  postedAt: string | null;
  thumbnailUrl: string | null;
}

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'pages', label: 'Monitored Pages' },
  { key: 'posts', label: 'All Posts' },
  { key: 'week', label: 'This Week' },
  { key: 'timing', label: 'Timing Heatmap' },
  { key: 'crawl', label: '🔗 Crawl Status' },
];

const POST_COLUMNS = ['Post', 'Type', 'Likes', 'Comments', 'Shares', 'Viral Score', 'Best Time', 'Posted'];
const DAY_LABELS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function asRecord(value: unknown): RecordLike {
  return value !== null && typeof value === 'object' ? (value as RecordLike) : {};
}

function readString(record: RecordLike, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }

  return null;
}

function readNumber(record: RecordLike, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return null;
}

function formatDate(value: string | null): string {
  if (!value) {
    return 'Not scanned yet';
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp));
}

function formatCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '-';
  }

  return new Intl.NumberFormat('en-US', {
    notation: value >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(value);
}

function formatScore(value: number): string {
  if (!Number.isFinite(value)) {
    return '0.000';
  }

  return value.toFixed(3);
}

function formatVelocity(value: number): string {
  if (!Number.isFinite(value)) {
    return '0.0000';
  }

  return value.toFixed(4);
}

function truncate(text: string | null, maxLength: number): string {
  if (!text) {
    return 'No caption available';
  }

  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function formatStatusLabel(value: string | null): string {
  const normalized = (value || 'active').trim().replace(/[_-]+/g, ' ');

  return normalized.replace(/\b\w/g, (character) => character.toUpperCase());
}

function getStatusBadgeClasses(value: string | null): string {
  switch ((value || 'active').trim().toLowerCase()) {
    case 'paused':
      return 'bg-[var(--color-warning-subtle)] text-[var(--color-warning)]';
    case 'error':
      return 'bg-[var(--color-error-subtle)] text-[var(--color-error)]';
    default:
      return 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]';
  }
}

function readPaginationTotal(value: unknown): number | null {
  const response = asRecord(value);
  const pagination = asRecord(response['pagination']);

  return readNumber(pagination, ['total']);
}

function normalizePage(page: OrganicViralMonitoredPage): NormalizedPage {
  const record = asRecord(page);

  return {
    id: String(record['id'] ?? ''),
    pageUrl: readString(record, ['pageUrl', 'page_url']) ?? '',
    pageName: readString(record, ['pageName', 'page_name']),
    pageCategory: readString(record, ['pageCategory', 'page_category']),
    followerCount: readNumber(record, ['followerCount', 'follower_count']),
    lastScanAt: readString(record, ['lastScanAt', 'lastScannedAt', 'last_scan_at']),
    status: readString(record, ['status']),
  };
}

function normalizePost(post: OrganicViralPost | OrganicViralHighlight | RecordLike): NormalizedPost {
  const record = asRecord(post);
  const rawId = record['id'];

  return {
    id: rawId === undefined || rawId === null ? '' : String(rawId),
    pageId: readString(record, ['pageId', 'page_id']),
    postUrl: readString(record, ['postUrl', 'post_url']),
    caption: readString(record, ['caption', 'content', 'description', 'title']),
    postType: readString(record, ['postType', 'post_type', 'type']),
    likesCount: readNumber(record, ['likesCount', 'likes_count', 'likes']) ?? 0,
    commentsCount: readNumber(record, ['commentsCount', 'comments_count', 'comments']) ?? 0,
    sharesCount: readNumber(record, ['sharesCount', 'shares_count', 'shares']) ?? 0,
    viralScore: readNumber(record, ['viralScore', 'viral_score']) ?? 0,
    postedAt: readString(record, ['postedAt', 'posted_at', 'createdAt', 'created_at']),
    thumbnailUrl: readString(record, ['thumbnailUrl', 'thumbnail_url']),
  };
}

function normalizeHighlights(
  payload: OrganicViralHighlight[] | Record<string, unknown> | null | undefined
): NormalizedPost[] {
  if (Array.isArray(payload)) {
    return payload.map((item) => normalizePost(item));
  }

  const record = asRecord(payload);
  const candidates = [record['highlights'], record['posts'], record['items']];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate.map((item) => normalizePost(item as RecordLike));
    }
  }

  return [];
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-[var(--color-text-secondary)]">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
      <span>{label}</span>
    </div>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="px-6 py-16 text-center text-[var(--color-text-secondary)]">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-surface-2)]">
        <svg
          className="h-6 w-6 text-[var(--color-text-muted)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 17v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v8m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v12a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
      </div>
      <p className="font-medium text-[var(--color-text-primary)]">{title}</p>
      <p className="mt-1 text-sm text-[var(--color-text-muted)]">{description}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

function AddPageModal({
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: {
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={isSubmitting ? undefined : onClose}
      />

      <div className="relative mx-4 w-full max-w-md surface p-6 shadow-[var(--shadow-lg)]">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
            Add Facebook Page
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-2 transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg
              className="h-5 w-5 text-[var(--color-text-muted)]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <form onSubmit={(event) => void onSubmit(event)}>
          <div className="mb-4">
            <label htmlFor="pageUrl" className="mb-2 block text-sm font-medium text-[var(--color-text-secondary)]">
              Page URL
            </label>
            <input
              id="pageUrl"
              name="pageUrl"
              type="url"
              placeholder="https://www.facebook.com/your-page"
              required
              className="input"
            />
          </div>

          <div className="mb-6">
            <label htmlFor="pageName" className="mb-2 block text-sm font-medium text-[var(--color-text-secondary)]">
              Display Name
            </label>
            <input
              id="pageName"
              name="pageName"
              type="text"
              placeholder="Optional internal label"
              className="input"
            />
          </div>

          {error ? (
            <div className="mb-4 rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
              {error}
            </div>
          ) : null}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn flex-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Adding...' : 'Add Page'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TimingBadge({
  timing,
  postedAt,
}: {
  timing: OrganicViralTimingSnapshot | null;
  postedAt: string | null;
}) {
  const match = findGoldenWindowMatch(postedAt, timing);

  if (!timing || timing.sampleSize === 0) {
    return (
      <span className="inline-flex rounded-full bg-[var(--color-surface-2)] px-3 py-1 text-xs font-semibold text-[var(--color-text-muted)]">
        Analyzing
      </span>
    );
  }

  if (!match) {
    return (
      <span className="inline-flex rounded-full bg-[var(--color-surface-2)] px-3 py-1 text-xs font-semibold text-[var(--color-text-secondary)]">
        Off-slot
      </span>
    );
  }

  return (
    <span className="inline-flex rounded-full bg-[var(--color-success-subtle)] px-3 py-1 text-xs font-semibold text-[var(--color-success)]">
      #{match.rank} Golden
    </span>
  );
}

export default function OrganicViralPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('pages');
  const [pages, setPages] = useState<NormalizedPage[]>([]);
  const [pagePostCounts, setPagePostCounts] = useState<Record<string, number | null>>({});
  const [pagePostCountsLoading, setPagePostCountsLoading] = useState<Record<string, boolean>>({});
  const [posts, setPosts] = useState<NormalizedPost[]>([]);
  const [highlights, setHighlights] = useState<NormalizedPost[]>([]);
  const [timing, setTiming] = useState<OrganicViralTimingSnapshot | null>(null);
  const [pagesLoading, setPagesLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [highlightsLoading, setHighlightsLoading] = useState(true);
  const [timingLoading, setTimingLoading] = useState(true);
  const [pagesError, setPagesError] = useState<string | null>(null);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [highlightsError, setHighlightsError] = useState<string | null>(null);
  const [timingError, setTimingError] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAddingPage, setIsAddingPage] = useState(false);
  const [addPageError, setAddPageError] = useState<string | null>(null);
  const [deletingPageId, setDeletingPageId] = useState<string | null>(null);
  const [isTriggeringScan, setIsTriggeringScan] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [isIngestModalOpen, setIsIngestModalOpen] = useState(false);
  const [authToken, setAuthToken] = useState<string>('');
  const [ingestMode, setIngestMode] = useState<'urls' | 'screenshots'>('urls');
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [ingestResult, setIngestResult] = useState<IngestResult | null>(null);
  const [screenshotResults, setScreenshotResults] = useState<ScreenshotIngestResult[]>([]);
  const [screenshotErrors, setScreenshotErrors] = useState<string[]>([]);
  const [screenshotProcessing, setScreenshotProcessing] = useState(0);
  const [screenshotTotal, setScreenshotTotal] = useState(0);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const pagePostCountsRequestId = useRef(0);

  const navigateToPage = useCallback((pageId: string) => {
    window.location.href = `/dashboard/organic-viral/page-detail?id=${encodeURIComponent(pageId)}`;
  }, []);

  const loadPagePostCounts = useCallback(async (pagesToLoad: NormalizedPage[]) => {
    const requestId = pagePostCountsRequestId.current + 1;
    pagePostCountsRequestId.current = requestId;

    if (pagesToLoad.length === 0) {
      setPagePostCounts({});
      setPagePostCountsLoading({});
      return;
    }

    setPagePostCountsLoading(
      Object.fromEntries(pagesToLoad.map((page) => [page.id, true]))
    );

    const countEntries = await Promise.all(
      pagesToLoad.map(async (page) => {
        const response = await fetchViralPosts({
          pageId: page.id,
          page: 1,
          limit: 1,
          sortBy: 'postedAt',
        });

        if (!response.success) {
          return [page.id, null] as const;
        }

        return [
          page.id,
          readPaginationTotal(response) ?? response.data.length,
        ] as const;
      })
    );

    if (pagePostCountsRequestId.current !== requestId) {
      return;
    }

    setPagePostCounts(Object.fromEntries(countEntries));
    setPagePostCountsLoading(
      Object.fromEntries(pagesToLoad.map((page) => [page.id, false]))
    );
  }, []);

  const queueInitialPageScan = useCallback(async (pageId: string) => {
    const token = await getAccessToken();

    if (!token) {
      throw new Error('No active session found');
    }

    const response = await fetch(`${API_URL}/api/v1/organic-viral/scan-queue`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ pageId, scanType: 'full', priority: 1 }),
    });

    if (!response.ok) {
      const payload = response.headers.get('content-type')?.includes('application/json')
        ? asRecord(await response.json())
        : {};

      throw new Error(
        readString(payload, ['error', 'message']) || `HTTP error ${response.status}`
      );
    }
  }, []);

  const loadPages = useCallback(async () => {
    setPagesLoading(true);
    setPagesError(null);

    const response = await fetchMonitoredPages();

    if (response.success) {
      const normalizedPages = response.data.map((page) => normalizePage(page));
      setPages(normalizedPages);
      void loadPagePostCounts(normalizedPages);
    } else {
      setPages([]);
      pagePostCountsRequestId.current += 1;
      setPagePostCounts({});
      setPagePostCountsLoading({});
      setPagesError(response.error || 'Failed to load monitored pages');
    }

    setPagesLoading(false);
  }, [loadPagePostCounts]);

  const loadPosts = useCallback(async () => {
    setPostsLoading(true);
    setPostsError(null);

    const response = await fetchViralPosts({
      page: 1,
      limit: 50,
      sortBy: 'postedAt',
    });

    if (response.success) {
      setPosts(response.data.map((post) => normalizePost(post)));
    } else {
      setPosts([]);
      setPostsError(response.error || 'Failed to load viral posts');
    }

    setPostsLoading(false);
  }, []);

  const loadHighlights = useCallback(async () => {
    setHighlightsLoading(true);
    setHighlightsError(null);

    const response = await fetchViralHighlights();

    if (response.success) {
      setHighlights(normalizeHighlights(response.data));
    } else {
      setHighlights([]);
      setHighlightsError(response.error || 'Failed to load highlights');
    }

    setHighlightsLoading(false);
  }, []);

  const loadTiming = useCallback(async () => {
    setTimingLoading(true);
    setTimingError(null);

    const response = await fetchOptimalTiming();

    if (response.success) {
      setTiming(normalizeTimingSnapshot(response.data));
    } else {
      setTiming(null);
      setTimingError(response.error || 'Failed to load timing heatmap');
    }

    setTimingLoading(false);
  }, []);

  const loadAllData = useCallback(async () => {
    await Promise.all([loadPages(), loadPosts(), loadHighlights(), loadTiming()]);
  }, [loadHighlights, loadPages, loadPosts, loadTiming]);

  useEffect(() => {
    void loadAllData();
    getAccessToken().then(t => { if (t) setAuthToken(t); }).catch(() => {});
    // Refresh auth token every 45 min (Supabase JWT = 1h)
    const tokenRefresh = setInterval(() => {
      getAccessToken().then(t => { if (t) setAuthToken(t); }).catch(() => {});
    }, 45 * 60 * 1000);
    return () => clearInterval(tokenRefresh);
  }, [loadAllData]);

  const pageNameById = new Map(
    pages.map((page) => [page.id, page.pageName || page.pageUrl] as const)
  );
  const heatmapMaxVelocity = getHeatmapMaxVelocity(timing);

  const handleAddPage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsAddingPage(true);
    setAddPageError(null);

    const formData = new FormData(event.currentTarget);
    const pageUrl = String(formData.get('pageUrl') ?? '').trim();
    const pageName = String(formData.get('pageName') ?? '').trim();

    const response = await addMonitoredPage(pageUrl, pageName || undefined);

    if (response.success) {
      const newPage = normalizePage(response.data);
      setIsAddModalOpen(false);
      setScanFeedback('Page added. Queueing initial scan...');

      if (newPage.id) {
        try {
          await queueInitialPageScan(newPage.id);
          setScanFeedback('Page added and initial scan queued.');
        } catch (error) {
          setScanFeedback(
            `Page added, but the initial scan could not be queued: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
        }
      } else {
        setScanFeedback('Page added, but the initial scan could not be queued: missing page ID.');
      }

      await loadPages();
    } else {
      setAddPageError(response.error || 'Failed to add monitored page');
    }

    setIsAddingPage(false);
  };

  const handleDeletePage = async (page: NormalizedPage) => {
    const confirmed = window.confirm(`Remove ${page.pageName || page.pageUrl} from monitoring?`);
    if (!confirmed) {
      return;
    }

    setDeletingPageId(page.id);
    setPagesError(null);

    const response = await deleteMonitoredPage(page.id);

    if (response.success) {
      await loadPages();
    } else {
      setPagesError(response.error || 'Failed to delete monitored page');
    }

    setDeletingPageId(null);
  };

  const handleTriggerScan = async () => {
    setIsTriggeringScan(true);
    setScanFeedback(null);

    const response = await triggerScan();

    if (response.success) {
      setScanFeedback(
        response.data?.scanId
          ? `Scan queued: ${response.data.scanId}`
          : response.data?.id
            ? `Scan queued: ${response.data.id}`
            : 'Scan queued successfully'
      );
    } else {
      setScanFeedback(response.error || 'Failed to trigger scan');
    }

    setIsTriggeringScan(false);
  };

  return (
    <div className="min-h-screen bg-[var(--color-background)] p-6 lg:p-8">
      <header className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[var(--color-text-primary)] lg:text-4xl">
            Organic Viral Intelligence
          </h1>
          <p className="mt-2 flex items-center gap-2 text-[var(--color-text-secondary)]">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
            Monitor Facebook pages and reels for viral organic content. Track engagement metrics and discover what resonates with audiences.
          </p>
          {scanFeedback ? (
            <div className="mt-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] px-4 py-3 text-sm text-[var(--color-text-secondary)]">
              {scanFeedback}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleTriggerScan}
            disabled={isTriggeringScan}
            className="btn disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isTriggeringScan ? 'Queueing...' : 'Scan Now'}
          </button>
          <button
            type="button"
            onClick={() => {
              setIngestError(null);
              setIngestResult(null);
              setIsIngestModalOpen(true);
            }}
            className="btn btn-primary"
          >
            <svg
              className="mr-2 h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            Bulk Ingest Reels
          </button>
          <button
            type="button"
            onClick={() => {
              setAddPageError(null);
              setIsAddModalOpen(true);
            }}
            className="btn"
          >
            <svg
              className="mr-2 h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Add Page
          </button>
        </div>
      </header>

      <nav className="mb-8">
        <div className="flex gap-1 overflow-x-auto rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`relative rounded-lg px-5 py-2.5 text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                activeTab === tab.key
                  ? 'bg-[var(--color-primary)] text-[var(--color-text-inverted)] shadow-[var(--shadow-glow)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      <section>
        {activeTab === 'pages' ? (
          <div className="surface p-6 lg:p-8">
            <div className="mb-6 flex flex-col gap-4 border-b border-[var(--color-border-subtle)] pb-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
                  Monitored Pages
                </h2>
                <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                  Add Facebook pages, keep track of scan activity, and jump into page-level post views.
                </p>
              </div>
              <div className="rounded-xl bg-[var(--color-surface-1)] px-4 py-3 text-sm text-[var(--color-text-secondary)]">
                {pages.length} page{pages.length === 1 ? '' : 's'} connected
              </div>
            </div>

            {pagesError ? (
              <div className="mb-6 rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
                {pagesError}
              </div>
            ) : null}

            {pagesLoading ? (
              <Spinner label="Loading monitored pages..." />
            ) : pages.length === 0 ? (
              <EmptyState
                title="No monitored pages yet"
                description="Add a Facebook page URL to start collecting organic posts and highlights."
                action={
                  <button type="button" onClick={() => setIsAddModalOpen(true)} className="btn btn-primary">
                    Add your first page
                  </button>
                }
              />
            ) : (
              <div className="grid gap-4">
                {pages.map((page) => (
                  <article
                    key={page.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigateToPage(page.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        navigateToPage(page.id);
                      }
                    }}
                    className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 focus:ring-offset-[var(--color-background)]"
                  >
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-display text-xl font-semibold text-[var(--color-text-primary)]">
                              {page.pageName || page.pageUrl}
                            </h3>
                            <a
                              href={page.pageUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(event) => event.stopPropagation()}
                              className="mt-2 block truncate text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]"
                            >
                              {page.pageUrl}
                            </a>
                          </div>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${getStatusBadgeClasses(page.status)}`}
                          >
                            {formatStatusLabel(page.status)}
                          </span>
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
                          <div className="rounded-xl bg-[var(--color-surface-2)] p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                              Followers
                            </p>
                            <p className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
                              {formatCount(page.followerCount)}
                            </p>
                          </div>

                          <div className="rounded-xl bg-[var(--color-surface-2)] p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                              Posts
                            </p>
                            {pagePostCountsLoading[page.id] ? (
                              <div className="mt-2 flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
                                <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
                                <span>Loading...</span>
                              </div>
                            ) : pagePostCounts[page.id] === 0 ? (
                              <div className="mt-2 flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
                                <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
                                <span>Awaiting Camoufox scan...</span>
                              </div>
                            ) : (
                              <p className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
                                {pagePostCounts[page.id] === null || pagePostCounts[page.id] === undefined
                                  ? '-'
                                  : formatCount(pagePostCounts[page.id])}
                              </p>
                            )}
                          </div>

                          <div className="rounded-xl bg-[var(--color-surface-2)] p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                              Last Scan
                            </p>
                            <p className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
                              {formatDate(page.lastScanAt)}
                            </p>
                          </div>

                          <div className="rounded-xl bg-[var(--color-surface-2)] p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                              Category
                            </p>
                            <p className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
                              {page.pageCategory || 'Unknown'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            navigateToPage(page.id);
                          }}
                          className="mt-5 inline-flex items-center text-sm font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-hover)]"
                        >
                          View Posts &rarr;
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            window.location.href = `/dashboard/organic-viral/page-detail?id=${encodeURIComponent(page.id)}`;
                          }}
                          className="rounded-lg border border-[var(--color-border-subtle)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-hover)]"
                        >
                          View Posts →
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleDeletePage(page);
                          }}
                          disabled={deletingPageId === page.id}
                          className="rounded-lg border border-[var(--color-border-subtle)] px-4 py-2 text-sm font-medium text-[var(--color-error)] transition-colors hover:bg-[var(--color-error-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {deletingPageId === page.id ? 'Removing...' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {activeTab === 'posts' ? (
          <div className="surface overflow-hidden">
            <div className="border-b border-[var(--color-border-subtle)] px-6 py-5">
              <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
                All Posts
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                Latest scanned posts sorted by post date.
              </p>
            </div>

            {postsError ? (
              <div className="m-6 rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
                {postsError}
              </div>
            ) : null}

            {postsLoading ? (
              <Spinner label="Loading viral posts..." />
            ) : posts.length === 0 ? (
              <EmptyState
                title="No posts yet"
                description="Run a scan after connecting pages to populate this feed."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-text-muted)]">
                      {POST_COLUMNS.map((column, index) => (
                        <th
                          key={column}
                          className={`px-6 py-4 font-medium ${index === 0 ? '' : 'text-center'}`}
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {posts.map((post) => (
                      <tr
                        key={post.id || `${post.pageId}-${post.postUrl}`}
                        className="border-b border-[var(--color-border-subtle)] last:border-b-0"
                      >
                        <td className="px-6 py-4 align-top">
                          <div className="flex items-start gap-4">
                            {post.thumbnailUrl ? (
                              <div
                                className="h-14 w-14 flex-none rounded-xl bg-cover bg-center"
                                style={{ backgroundImage: `url(${post.thumbnailUrl})` }}
                              />
                            ) : null}
                            <div className="min-w-0">
                              <p className="font-medium text-[var(--color-text-primary)]">
                                {truncate(post.caption, 120)}
                              </p>
                              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                                {post.pageId ? pageNameById.get(post.pageId) || post.pageId : 'Unknown page'}
                              </p>
                              {post.postUrl ? (
                                <a
                                  href={post.postUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-2 inline-flex text-xs font-medium text-[var(--color-primary)] hover:underline"
                                >
                                  Open post
                                </a>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center align-top text-[var(--color-text-secondary)]">
                          {post.postType || '-'}
                        </td>
                        <td className="px-6 py-4 text-center align-top text-[var(--color-text-primary)]">
                          {formatCount(post.likesCount)}
                        </td>
                        <td className="px-6 py-4 text-center align-top text-[var(--color-text-primary)]">
                          {formatCount(post.commentsCount)}
                        </td>
                        <td className="px-6 py-4 text-center align-top text-[var(--color-text-primary)]">
                          {formatCount(post.sharesCount)}
                        </td>
                        <td className="px-6 py-4 text-center align-top font-semibold text-[var(--color-primary)]">
                          {formatScore(post.viralScore)}
                        </td>
                        <td className="px-6 py-4 text-center align-top">
                          <div className="flex flex-col items-center gap-2">
                            <TimingBadge timing={timing} postedAt={post.postedAt} />
                            {findGoldenWindowMatch(post.postedAt, timing) ? (
                              <span className="text-xs text-[var(--color-text-muted)]">
                                {findGoldenWindowMatch(post.postedAt, timing)?.label}
                              </span>
                            ) : timing?.goldenWindows[0] ? (
                              <span className="text-xs text-[var(--color-text-muted)]">
                                Best: {timing.goldenWindows[0].label}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center align-top text-[var(--color-text-secondary)]">
                          {formatDate(post.postedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        {activeTab === 'timing' ? (
          <div className="surface overflow-hidden">
            <div className="border-b border-[var(--color-border-subtle)] px-6 py-5">
              <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
                Algorithmic Slot Timing
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                Average hourly viral velocity by day and hour. Golden windows highlight the three strongest posting slots in UTC.
              </p>
            </div>

            {timingError ? (
              <div className="m-6 rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
                {timingError}
              </div>
            ) : null}

            {timingLoading ? (
              <Spinner label="Computing optimal timing..." />
            ) : !timing || timing.sampleSize === 0 ? (
              <EmptyState
                title="Not enough timing data yet"
                description="Scan and ingest posts with published timestamps to unlock the slot heatmap and golden windows."
              />
            ) : (
              <div className="p-6">
                <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
                  <div className="overflow-hidden rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)]">
                    <div className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-px bg-[var(--color-border-subtle)] p-px text-[11px]">
                      <div className="flex items-center justify-center bg-[var(--color-surface-2)] px-2 py-3 font-semibold uppercase tracking-[0.16em] text-[var(--color-text-muted)]">
                        Day
                      </div>
                      {Array.from({ length: 24 }, (_, hour) => (
                        <div
                          key={`hour-${hour}`}
                          className="flex items-center justify-center bg-[var(--color-surface-2)] px-1 py-3 font-semibold text-[var(--color-text-muted)]"
                        >
                          {hour}
                        </div>
                      ))}

                      {timing.heatmap.map((row, day) => (
                        <Fragment key={`day-${day}`}>
                          <div className="flex items-center justify-center bg-[var(--color-surface-2)] px-2 py-3 font-semibold text-[var(--color-text-secondary)]">
                            {DAY_LABELS_SHORT[day]}
                          </div>
                          {row.map((slot) => {
                            const intensity =
                              heatmapMaxVelocity > 0 ? Math.min(slot.avgVelocity / heatmapMaxVelocity, 1) : 0;
                            const backgroundColor = slot.isGoldenWindow
                              ? `rgba(34, 197, 94, ${0.18 + intensity * 0.52})`
                              : `rgba(245, 183, 73, ${0.08 + intensity * 0.72})`;

                            return (
                              <div
                                key={`${slot.day}-${slot.hour}`}
                                title={`${slot.label} | Avg velocity ${formatVelocity(slot.avgVelocity)} | ${slot.postCount} posts`}
                                className={`group relative flex aspect-square items-center justify-center px-1 py-2 text-center text-[10px] font-semibold ${
                                  slot.isGoldenWindow
                                    ? 'text-[var(--color-success)]'
                                    : 'text-[var(--color-text-secondary)]'
                                }`}
                                style={{ backgroundColor }}
                              >
                                <span>{slot.postCount > 0 ? formatVelocity(slot.avgVelocity) : '-'}</span>
                                {slot.isGoldenWindow ? (
                                  <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--color-success)]" />
                                ) : null}
                              </div>
                            );
                          })}
                        </Fragment>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                        Golden Windows
                      </p>
                      <div className="mt-4 space-y-3">
                        {timing.goldenWindows.map((window) => (
                          <div
                            key={`${window.day}-${window.hour}`}
                            className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] p-4"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="rounded-full bg-[var(--color-success-subtle)] px-3 py-1 text-xs font-semibold text-[var(--color-success)]">
                                #{window.rank}
                              </span>
                              <span className="text-xs text-[var(--color-text-muted)]">
                                {window.postCount} posts
                              </span>
                            </div>
                            <p className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
                              {window.label}
                            </p>
                            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                              Avg velocity {formatVelocity(window.avgVelocity)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-5 text-sm text-[var(--color-text-secondary)]">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {formatCount(timing.sampleSize)} posts analyzed
                      </p>
                      <p className="mt-2">
                        Last computed {formatDate(timing.computedAt)} using normalized viral-score velocity by publish hour.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {activeTab === 'week' ? (
          highlightsLoading ? (
            <Spinner label="Loading weekly highlights..." />
          ) : highlights.length === 0 ? (
            <div className="surface">
              {highlightsError ? (
                <div className="m-6 rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
                  {highlightsError}
                </div>
              ) : null}
              <EmptyState
                title="No highlights yet"
                description="Highlights will appear here after recent posts are scanned."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 lg:gap-6">
              {highlights.map((highlight, index) => (
                <article key={highlight.id || `${highlight.postUrl}-${index}`} className="surface p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-secondary)]/10 text-[var(--color-secondary)]">
                      <svg
                        className="h-5 w-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                        />
                      </svg>
                    </div>
                    <span className="rounded-full bg-[var(--color-primary-subtle)] px-3 py-1 text-xs font-semibold text-[var(--color-primary)]">
                      #{index + 1}
                    </span>
                  </div>

                  <p className="text-sm text-[var(--color-text-muted)]">
                    {highlight.pageId ? pageNameById.get(highlight.pageId) || highlight.pageId : 'Unknown page'}
                  </p>
                  <h2 className="mt-2 font-display text-lg font-medium text-[var(--color-text-primary)]">
                    {truncate(highlight.caption, 90)}
                  </h2>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl bg-[var(--color-surface-1)] p-3">
                      <p className="text-[var(--color-text-muted)]">Viral Score</p>
                      <p className="mt-1 font-semibold text-[var(--color-primary)]">
                        {formatScore(highlight.viralScore)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--color-surface-1)] p-3">
                      <p className="text-[var(--color-text-muted)]">Posted</p>
                      <p className="mt-1 font-semibold text-[var(--color-text-primary)]">
                        {formatDate(highlight.postedAt)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--color-surface-1)] p-3">
                      <p className="text-[var(--color-text-muted)]">Likes</p>
                      <p className="mt-1 font-semibold text-[var(--color-text-primary)]">
                        {formatCount(highlight.likesCount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--color-surface-1)] p-3">
                      <p className="text-[var(--color-text-muted)]">Comments + Shares</p>
                      <p className="mt-1 font-semibold text-[var(--color-text-primary)]">
                        {formatCount(highlight.commentsCount + highlight.sharesCount)}
                      </p>
                    </div>
                  </div>

                  {highlight.postUrl ? (
                    <a
                      href={highlight.postUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-5 inline-flex text-sm font-medium text-[var(--color-primary)] hover:underline"
                    >
                      View post
                    </a>
                  ) : null}
                </article>
              ))}
            </div>
          )
        ) : null}

        {activeTab === 'crawl' ? (
          <CrawlStatus
            apiUrl={API_URL}
            authToken={authToken}
            onRefresh={() => {
              void loadPages();
              void loadPosts();
            }}
          />
        ) : null}
      </section>

      {isAddModalOpen ? (
        <AddPageModal
          isSubmitting={isAddingPage}
          error={addPageError}
          onClose={() => {
            if (!isAddingPage) {
              setIsAddModalOpen(false);
            }
          }}
          onSubmit={handleAddPage}
        />
      ) : null}

      {isIngestModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={isIngesting ? undefined : () => { setIsIngestModalOpen(false); setSelectedFiles([]); setFilePreviews([]); }}
          />
          <div className="relative mx-4 w-full max-w-xl surface p-6 shadow-[var(--shadow-lg)] max-h-[90vh] overflow-y-auto">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
                Add Reels & Posts
              </h2>
              <button
                type="button"
                onClick={() => { setIsIngestModalOpen(false); setSelectedFiles([]); setFilePreviews([]); }}
                disabled={isIngesting}
                className="rounded-lg p-2 transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg className="h-5 w-5 text-[var(--color-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Mode Tabs */}
            <div className="mb-5 flex gap-1 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-1">
              <button
                type="button"
                onClick={() => setIngestMode('urls')}
                className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                  ingestMode === 'urls'
                    ? 'bg-[var(--color-primary)] text-white shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                🔗 Paste URLs
              </button>
              <button
                type="button"
                onClick={() => setIngestMode('screenshots')}
                className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                  ingestMode === 'screenshots'
                    ? 'bg-[var(--color-primary)] text-white shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                📸 Upload Screenshots
              </button>
            </div>

            {/* URL Mode */}
            {ingestMode === 'urls' ? (
              <form onSubmit={async (e: FormEvent<HTMLFormElement>) => {
                e.preventDefault();
                setIngestError(null);
                setIngestResult(null);
                setIsIngesting(true);

                const formData = new FormData(e.currentTarget);
                const rawUrls = String(formData.get('urls') || '');
                const urls = rawUrls
                  .split(/[\n,]+/)
                  .map((u) => u.trim().replace(/^<|>$/g, ''))
                  .filter((u) => u.startsWith('http'));

                if (urls.length === 0) {
                  setIngestError('Please enter at least one valid URL');
                  setIsIngesting(false);
                  return;
                }

                const response = await ingestPostUrls(urls);

                if (response.success) {
                  setIngestResult(response.data);
                  void loadPages();
                  void loadPosts();
                } else {
                  setIngestError(response.error || 'Ingestion failed');
                }

                setIsIngesting(false);
              }}>
                <div className="mb-4">
                  <label htmlFor="urls" className="mb-2 block text-sm font-medium text-[var(--color-text-secondary)]">
                    Facebook Reel / Post URLs
                  </label>
                  <textarea
                    id="urls"
                    name="urls"
                    rows={6}
                    placeholder={`Paste one URL per line:\nhttps://www.facebook.com/reel/1412531767206466\nhttps://www.facebook.com/reel/1964087694451866\n...`}
                    className="input font-mono text-sm"
                    style={{ resize: 'vertical' }}
                  />
                  <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                    Pages are auto-detected and added to your monitored list. Engagement data is scraped automatically.
                  </p>
                </div>

                {ingestError ? (
                  <div className="mb-4 rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
                    {ingestError}
                  </div>
                ) : null}

                {ingestResult ? (
                  <div className="mb-4 rounded-lg bg-[var(--color-success-subtle,#ecfdf5)] border border-[var(--color-success,#10b981)] p-4 text-sm">
                    <p className="font-medium text-[var(--color-success,#10b981)]">
                      ✅ Ingested {ingestResult.ingested} post{ingestResult.ingested !== 1 ? 's' : ''}
                      {ingestResult.failed > 0 ? ` · ${ingestResult.failed} failed` : ''}
                    </p>
                    {ingestResult.detectedPages && ingestResult.detectedPages.length > 0 ? (
                      <p className="mt-1 text-[var(--color-text-secondary)]">
                        Pages detected: {ingestResult.detectedPages.map((dp) => dp.pageUrl.replace('https://www.facebook.com/', '')).join(', ')}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setIsIngestModalOpen(false); setSelectedFiles([]); setFilePreviews([]); }}
                    disabled={isIngesting}
                    className="btn flex-1"
                  >
                    {ingestResult ? 'Done' : 'Cancel'}
                  </button>
                  {!ingestResult ? (
                    <button
                      type="submit"
                      disabled={isIngesting}
                      className="btn btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isIngesting ? 'Ingesting...' : 'Ingest URLs'}
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}

            {/* Screenshot Mode */}
            {ingestMode === 'screenshots' ? (
              <div>
                {/* Drop zone / file picker */}
                <div
                  className="relative rounded-xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-surface-1)] p-6 text-center transition-colors hover:border-[var(--color-primary)]"
                  onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = 'var(--color-primary)'; }}
                  onDragLeave={(e) => { e.currentTarget.style.borderColor = ''; }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.currentTarget.style.borderColor = '';
                    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
                    if (files.length === 0) return;
                    setSelectedFiles((prev) => [...prev, ...files]);
                    const newPreviews = files.map((f) => URL.createObjectURL(f));
                    setFilePreviews((prev) => [...prev, ...newPreviews]);
                  }}
                >
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length === 0) return;
                      setSelectedFiles((prev) => [...prev, ...files]);
                      const newPreviews = files.map((f) => URL.createObjectURL(f));
                      setFilePreviews((prev) => [...prev, ...newPreviews]);
                      e.target.value = '';
                    }}
                  />
                  <svg className="mx-auto h-10 w-10 text-[var(--color-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                    Drop screenshots here or click to select
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                    AI vision extracts page name, engagement numbers & caption
                  </p>
                </div>

                {/* Image Previews */}
                {selectedFiles.length > 0 && !isIngesting && screenshotResults.length === 0 ? (
                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-sm font-medium text-[var(--color-text-secondary)]">
                        {selectedFiles.length} screenshot{selectedFiles.length !== 1 ? 's' : ''} selected
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          filePreviews.forEach((url) => URL.revokeObjectURL(url));
                          setSelectedFiles([]);
                          setFilePreviews([]);
                        }}
                        className="text-xs text-[var(--color-error)] hover:underline"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {filePreviews.map((preview, i) => (
                        <div key={i} className="group relative aspect-square overflow-hidden rounded-lg border border-[var(--color-border-subtle)]">
                          <img src={preview} alt={`Screenshot ${i + 1}`} className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(preview);
                              setSelectedFiles((prev) => prev.filter((_, idx) => idx !== i));
                              setFilePreviews((prev) => prev.filter((_, idx) => idx !== i));
                            }}
                            className="absolute right-1 top-1 hidden rounded-full bg-black/70 p-1 text-white group-hover:block"
                          >
                            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                          <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                            {selectedFiles[i]?.name.slice(0, 15)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Processing Progress */}
                {isIngesting && screenshotProcessing > 0 ? (
                  <div className="mt-4 rounded-lg bg-[var(--color-surface-1)] p-4">
                    <div className="mb-2 flex items-center gap-3">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
                      <span className="text-sm text-[var(--color-text-secondary)]">
                        Processing screenshot {screenshotProcessing} of {screenshotTotal}...
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                        style={{ width: `${(screenshotProcessing / screenshotTotal) * 100}%` }}
                      />
                    </div>
                    {/* Show results as they come in */}
                    {screenshotResults.length > 0 ? (
                      <div className="mt-3 space-y-1.5">
                        {screenshotResults.map((r, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                            <span className="text-green-500">✅</span>
                            <span className="font-medium">{r.page.pageName || r.extracted.pageName}</span>
                            <span>— 👍{r.extracted.likes.toLocaleString()} · 💬{r.extracted.comments.toLocaleString()} · 🔄{r.extracted.shares.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Results */}
                {!isIngesting && screenshotResults.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <p className="text-sm font-medium text-[var(--color-success,#10b981)]">
                      ✅ Processed {screenshotResults.length} screenshot{screenshotResults.length !== 1 ? 's' : ''}
                      {screenshotErrors.length > 0 ? ` · ${screenshotErrors.length} failed` : ''}
                    </p>
                    {screenshotResults.map((r, i) => (
                      <div key={i} className="rounded-lg bg-[var(--color-surface-1)] border border-[var(--color-border-subtle)] p-3">
                        <div className="flex items-start gap-3">
                          {filePreviews[i] ? (
                            <img src={filePreviews[i]} alt="" className="h-12 w-12 flex-none rounded-lg object-cover" />
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-[var(--color-text-primary)]">
                              {r.page.pageName || r.extracted.pageName}
                              {r.page.isNew ? (
                                <span className="ml-2 rounded-full bg-[var(--color-primary-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-primary)]">
                                  NEW PAGE
                                </span>
                              ) : null}
                            </p>
                            <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
                              👍 {r.extracted.likes.toLocaleString()} · 💬 {r.extracted.comments.toLocaleString()} · 🔄 {r.extracted.shares.toLocaleString()}
                            </p>
                            {r.extracted.caption ? (
                              <p className="mt-1 text-xs text-[var(--color-text-muted)] line-clamp-2">
                                {r.extracted.caption}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    ))}
                    {screenshotErrors.map((err, i) => (
                      <div key={`err-${i}`} className="rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
                        ❌ {err}
                      </div>
                    ))}
                  </div>
                ) : null}

                {ingestError ? (
                  <div className="mt-4 rounded-lg bg-[var(--color-error-subtle)] p-3 text-sm text-[var(--color-error)]">
                    {ingestError}
                  </div>
                ) : null}

                {/* Action buttons */}
                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setIsIngestModalOpen(false); setSelectedFiles([]); setFilePreviews([]); }}
                    disabled={isIngesting}
                    className="btn flex-1"
                  >
                    {screenshotResults.length > 0 ? 'Done' : 'Cancel'}
                  </button>
                  {selectedFiles.length > 0 && screenshotResults.length === 0 ? (
                    <button
                      type="button"
                      disabled={isIngesting}
                      onClick={async () => {
                        setIngestError(null);
                        setScreenshotResults([]);
                        setScreenshotErrors([]);
                        setScreenshotTotal(selectedFiles.length);
                        setScreenshotProcessing(0);
                        setIsIngesting(true);

                        const results: ScreenshotIngestResult[] = [];
                        const errors: string[] = [];

                        for (let i = 0; i < selectedFiles.length; i++) {
                          setScreenshotProcessing(i + 1);
                          try {
                            const res = await ingestScreenshot(selectedFiles[i]);
                            if (res.success) {
                              results.push(res.data);
                              setScreenshotResults([...results]);
                            } else {
                              errors.push(`${selectedFiles[i].name}: ${res.error || 'Failed'}`);
                              setScreenshotErrors([...errors]);
                            }
                          } catch {
                            errors.push(`${selectedFiles[i].name}: Network error`);
                            setScreenshotErrors([...errors]);
                          }
                        }

                        setScreenshotResults(results);
                        setScreenshotErrors(errors);
                        setIsIngesting(false);
                        if (results.length > 0) { void loadPages(); void loadPosts(); }
                      }}
                      className="btn btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isIngesting ? 'Processing...' : `Analyze ${selectedFiles.length} Screenshot${selectedFiles.length !== 1 ? 's' : ''}`}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
