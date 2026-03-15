'use client';

import { useEffect, useMemo, useState } from 'react';

export interface DiscoveredPage {
  id: string;
  orgId: string;
  pageUrl: string;
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
  source: string;
  status: 'suggested' | 'approved' | 'rejected' | 'monitoring';
  samplePosts: Array<{ caption?: string; likes?: number; shares?: number; type?: string }>;
  relevanceScore: number | null;
  rejectedReason: string | null;
  createdAt: string;
}

export interface DiscoveryStats {
  total: number;
  suggested: number;
  approved: number;
  rejected: number;
  monitoring: number;
}

export interface DiscoveryPanelProps {
  pages: DiscoveredPage[];
  stats: DiscoveryStats | null;
  loading?: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string, reason?: string) => void;
  onStartMonitoring: (id: string) => void;
  onBulkApprove: (ids: string[]) => void;
  onBulkReject: (ids: string[]) => void;
}

const statusClasses: Record<DiscoveredPage['status'], string> = {
  suggested: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  rejected: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  monitoring: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
};

function formatCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return 'Followers unknown';
  }

  return `${new Intl.NumberFormat('en-US', {
    notation: value >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(value)} followers`;
}

function formatCreatedAt(value: string): string {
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

function truncateText(value: string | undefined, maxLength: number): string {
  if (!value) {
    return 'No caption available';
  }

  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}...` : value;
}

function normalizeUrl(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value.replace(/^\/+/, '')}`;
}

function formatRelevanceScore(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }

  const normalized = value <= 1 ? value * 100 : value;
  return `${Math.round(normalized)}% match`;
}

function readSourceRecord(source: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(source) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function getStringValue(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

function parseSource(source: string): string {
  const record = readSourceRecord(source);

  if (record) {
    const pageName = getStringValue(record, ['pageName', 'sourcePageName', 'fromPage', 'viaPage']);
    if (pageName) {
      return `Found via ${pageName}`;
    }

    const keyword = getStringValue(record, ['keyword', 'search', 'query', 'term']);
    if (keyword) {
      return `Search: ${keyword}`;
    }
  }

  const normalized = source.trim();

  if (!normalized) {
    return 'Unknown source';
  }

  const searchMatch = normalized.match(/(?:search|keyword|query|term)\s*[:=-]\s*(.+)$/i);
  if (searchMatch?.[1]) {
    return `Search: ${searchMatch[1].trim()}`;
  }

  const viaMatch = normalized.match(/(?:found via|via|from page|page)\s*[:=-]\s*(.+)$/i);
  if (viaMatch?.[1]) {
    return `Found via ${viaMatch[1].trim()}`;
  }

  if (/search/i.test(normalized)) {
    return `Search: ${normalized.replace(/^search\s*/i, '').replace(/^[:=-]\s*/, '') || 'Manual query'}`;
  }

  return `Found via ${normalized}`;
}

function formatEngagement(post: DiscoveredPage['samplePosts'][number]): string {
  const likes = typeof post.likes === 'number' && Number.isFinite(post.likes) ? post.likes : null;
  const shares = typeof post.shares === 'number' && Number.isFinite(post.shares) ? post.shares : null;

  if (likes === null && shares === null) {
    return 'Engagement unavailable';
  }

  const parts = [];

  if (likes !== null) {
    parts.push(`${new Intl.NumberFormat('en-US', { notation: 'compact' }).format(likes)} likes`);
  }

  if (shares !== null) {
    parts.push(`${new Intl.NumberFormat('en-US', { notation: 'compact' }).format(shares)} shares`);
  }

  return parts.join(' • ');
}

function getSummary(stats: DiscoveryStats | null, pages: DiscoveredPage[]) {
  if (stats) {
    return stats;
  }

  return pages.reduce<DiscoveryStats>(
    (accumulator, page) => {
      accumulator.total += 1;
      accumulator[page.status] += 1;
      return accumulator;
    },
    {
      total: 0,
      suggested: 0,
      approved: 0,
      rejected: 0,
      monitoring: 0,
    }
  );
}

function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/5 rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-3 w-2/5 rounded bg-gray-200 dark:bg-gray-800" />
        </div>
        <div className="h-5 w-5 rounded bg-gray-200 dark:bg-gray-800" />
      </div>
      <div className="mb-4 h-8 rounded-lg bg-gray-100 dark:bg-gray-800" />
      <div className="space-y-2">
        <div className="h-20 rounded-lg bg-gray-100 dark:bg-gray-800" />
        <div className="h-20 rounded-lg bg-gray-100 dark:bg-gray-800" />
      </div>
      <div className="mt-4 flex gap-2">
        <div className="h-8 flex-1 rounded-lg bg-gray-100 dark:bg-gray-800" />
        <div className="h-8 flex-1 rounded-lg bg-gray-100 dark:bg-gray-800" />
      </div>
    </div>
  );
}

export function DiscoveryPanel({
  pages,
  stats,
  loading = false,
  onApprove,
  onReject,
  onStartMonitoring,
  onBulkApprove,
  onBulkReject,
}: DiscoveryPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejectOpenIds, setRejectOpenIds] = useState<string[]>([]);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  useEffect(() => {
    const validIds = new Set(pages.map((page) => page.id));
    setSelectedIds((current) => current.filter((id) => validIds.has(id)));
    setRejectOpenIds((current) => current.filter((id) => validIds.has(id)));
    setRejectReasons((current) => {
      const nextEntries = Object.entries(current).filter(([id]) => validIds.has(id));
      return nextEntries.length === Object.keys(current).length ? current : Object.fromEntries(nextEntries);
    });
  }, [pages]);

  const summary = useMemo(() => getSummary(stats, pages), [stats, pages]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const rejectOpenSet = useMemo(() => new Set(rejectOpenIds), [rejectOpenIds]);

  const toggleSelected = (pageId: string) => {
    setSelectedIds((current) =>
      current.includes(pageId) ? current.filter((id) => id !== pageId) : [...current, pageId]
    );
  };

  const toggleAll = () => {
    setSelectedIds((current) => (current.length === pages.length ? [] : pages.map((page) => page.id)));
  };

  const toggleRejectInput = (pageId: string) => {
    setRejectOpenIds((current) =>
      current.includes(pageId) ? current.filter((id) => id !== pageId) : [...current, pageId]
    );
  };

  const submitReject = (pageId: string) => {
    const reason = rejectReasons[pageId]?.trim();
    onReject(pageId, reason || undefined);
    setSelectedIds((current) => current.filter((id) => id !== pageId));
    setRejectOpenIds((current) => current.filter((id) => id !== pageId));
    setRejectReasons((current) => {
      const next = { ...current };
      delete next[pageId];
      return next;
    });
  };

  const handleBulkApprove = () => {
    if (!selectedIds.length) {
      return;
    }

    onBulkApprove(selectedIds);
    setSelectedIds([]);
  };

  const handleBulkReject = () => {
    if (!selectedIds.length) {
      return;
    }

    onBulkReject(selectedIds);
    setSelectedIds([]);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <div className="h-7 w-32 animate-pulse rounded-full bg-gray-200 dark:bg-gray-800" />
          <div className="h-7 w-28 animate-pulse rounded-full bg-gray-200 dark:bg-gray-800" />
          <div className="h-7 w-32 animate-pulse rounded-full bg-gray-200 dark:bg-gray-800" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }, (_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      </div>
    );
  }

  if (!pages.length) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-6 py-16 text-center dark:border-gray-700 dark:bg-gray-900/60">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm dark:bg-gray-950">
          🔎
        </div>
        <h3 className="mt-4 text-lg font-semibold text-gray-900 dark:text-white">
          No page suggestions yet
        </h3>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          Scrape more pages to discover related content.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
          {summary.suggested} suggestions
        </span>
        <span className="text-sm text-gray-400">·</span>
        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          {summary.approved} approved
        </span>
        <span className="text-sm text-gray-400">·</span>
        <span className="inline-flex items-center rounded-full bg-sky-100 px-2 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
          {summary.monitoring} monitoring
        </span>
      </div>

      {selectedIds.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-sky-900 dark:bg-sky-950/40">
          <p className="text-sm font-medium text-sky-900 dark:text-sky-100">
            {selectedIds.length} selected
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleBulkApprove}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
            >
              <span aria-hidden="true">✅</span>
              Approve Selected
            </button>
            <button
              type="button"
              onClick={handleBulkReject}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-rose-500"
            >
              <span aria-hidden="true">❌</span>
              Reject Selected
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <label className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
          <input
            type="checkbox"
            checked={pages.length > 0 && selectedIds.length === pages.length}
            onChange={toggleAll}
            className="h-4 w-4 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
          />
          Select all
        </label>
        <span className="text-xs text-gray-500 dark:text-gray-400">{summary.total} total pages</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {pages.map((page) => {
          const sourceLabel = parseSource(page.source);
          const rejectOpen = rejectOpenSet.has(page.id);
          const isSelected = selectedIdSet.has(page.id);
          const hasPosts = page.samplePosts.length > 0;
          const relevanceScoreLabel = formatRelevanceScore(page.relevanceScore);

          return (
            <article
              key={page.id}
              className="rounded-xl border border-gray-200 bg-white p-4 transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="flex items-start justify-between gap-3">
                <label className="mt-1 inline-flex shrink-0 cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelected(page.id)}
                    className="h-4 w-4 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
                    aria-label={`Select ${page.pageName || page.pageUrl}`}
                  />
                </label>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                      {page.pageName || 'Untitled page'}
                    </h3>
                    {page.pageCategory ? (
                      <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                        {page.pageCategory}
                      </span>
                    ) : null}
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold ${statusClasses[page.status]}`}
                    >
                      {page.status}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
                    <span>{formatCount(page.followerCount)}</span>
                    {relevanceScoreLabel ? <span>{relevanceScoreLabel}</span> : null}
                    <span>Added {formatCreatedAt(page.createdAt)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex max-w-full items-center rounded-full bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <span className="truncate">{sourceLabel}</span>
                </span>
                {page.rejectedReason ? (
                  <span className="inline-flex max-w-full items-center rounded-full bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                    <span className="truncate">Reason: {page.rejectedReason}</span>
                  </span>
                ) : null}
              </div>

              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Sample posts
                  </p>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {Math.min(page.samplePosts.length, 3)} preview
                  </span>
                </div>

                {hasPosts ? (
                  <div className="grid gap-2">
                    {page.samplePosts.slice(0, 3).map((post, index) => (
                      <div
                        key={`${page.id}-post-${index}`}
                        className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-950"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            {post.type || 'Post'}
                          </span>
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {formatEngagement(post)}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-5 text-gray-700 dark:text-gray-300">
                          {truncateText(post.caption, 120)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-400">
                    No sample posts available yet.
                  </div>
                )}
              </div>

              {rejectOpen ? (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/40">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                    Reject reason
                  </label>
                  <input
                    type="text"
                    value={rejectReasons[page.id] || ''}
                    onChange={(event) =>
                      setRejectReasons((current) => ({ ...current, [page.id]: event.target.value }))
                    }
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        submitReject(page.id);
                      }
                    }}
                    placeholder="Optional reason"
                    className="mt-2 w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none ring-0 placeholder:text-gray-400 focus:border-rose-400 dark:border-rose-900 dark:bg-gray-900 dark:text-white"
                  />
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => submitReject(page.id)}
                      className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-rose-500"
                    >
                      <span aria-hidden="true">❌</span>
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleRejectInput(page.id)}
                      className="inline-flex items-center rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onApprove(page.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                >
                  <span aria-hidden="true">✅</span>
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => toggleRejectInput(page.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                >
                  <span aria-hidden="true">❌</span>
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => onStartMonitoring(page.id)}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-sky-500"
                >
                  <span aria-hidden="true">▶️</span>
                  Start Monitoring
                </button>
                <a
                  href={normalizeUrl(page.pageUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <span aria-hidden="true">👁️</span>
                  Open on FB
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export default DiscoveryPanel;
