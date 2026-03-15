'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import FilterBar, { type DateRange, type ContentTypeFilter } from '@/components/organic-viral/FilterBar';
import PageAnalyticsHeader from '@/components/organic-viral/PageAnalyticsHeader';
import PostGrid from '@/components/organic-viral/PostGrid';
import { triggerScan } from '@/lib/api';
import { fetchPageDetail, fetchPagePosts } from '@/lib/organic-viral-api';
import {
  ANALYSIS_DEFINITIONS,
  normalizeOrganicViralPost,
  type AnalysisKey,
  type NormalizedPost,
} from '@/lib/organic-viral-normalized';
import { fetchPageStats, type PageStatsResponse } from '@/lib/page-stats-api';

type RecordLike = Record<string, unknown>;
type ViewMode = 'grid' | 'list' | 'cards';
type SortKey = 'viralScore' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'postedAt';
type SortOrder = 'asc' | 'desc';
type PostTypeFilter = 'all' | 'reel' | 'video' | 'photo' | 'text' | 'link';

interface NormalizedPageDetail {
  id: string;
  pageName: string | null;
  pageUrl: string | null;
  followerCount: number | null;
  totalPosts: number;
  lastScanAt: string | null;
  status: string | null;
}

interface PaginationMeta {
  currentPage: number | null;
  nextPage: number | null;
  totalPages: number | null;
  totalItems: number | null;
  hasMore: boolean | null;
}

const PAGE_SIZE = 100;
const MAX_PAGE_FETCHES = 10;
const DEFAULT_VIRAL_THRESHOLD = 20;
const POST_TYPE_OPTIONS: PostTypeFilter[] = ['all', 'reel', 'video', 'photo', 'text', 'link'];
const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'viralScore', label: 'Viral score' },
  { value: 'likesCount', label: 'Likes' },
  { value: 'commentsCount', label: 'Comments' },
  { value: 'sharesCount', label: 'Shares' },
  { value: 'postedAt', label: 'Date posted' },
];

function asRecord(value: unknown): RecordLike {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordLike)
    : {};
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

function readBoolean(record: RecordLike, keys: string[]): boolean | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      if (value === 'true') {
        return true;
      }

      if (value === 'false') {
        return false;
      }
    }
  }

  return null;
}

function readNestedRecord(record: RecordLike, keys: string[]): RecordLike {
  for (const key of keys) {
    const value = record[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as RecordLike;
    }
  }

  return {};
}

function formatCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '-';
  }

  return new Intl.NumberFormat('en-US', {
    notation: value >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value);
}

function formatScore(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : '0.0';
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatDate(value: string | null, includeTime = false): string {
  if (!value) {
    return 'Not available';
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(includeTime
      ? {
          hour: 'numeric',
          minute: '2-digit',
        }
      : {}),
  }).format(new Date(timestamp));
}

function truncate(text: string | null, maxLength: number): string {
  if (!text) {
    return 'No caption available';
  }

  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function formatLabel(value: string | null): string {
  if (!value) {
    return 'Unknown';
  }

  return value
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
    .join(' ');
}

function getDateValue(value: string | null): number | null {
  if (!value) {
    return null;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function getPostsPayload(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  const record = asRecord(payload);
  const candidateKeys = ['posts', 'items', 'data', 'results', 'rows'];

  for (const key of candidateKeys) {
    const candidate = record[key];
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }

  const nested = readNestedRecord(record, ['data', 'payload', 'result']);
  for (const key of candidateKeys) {
    const candidate = nested[key];
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }

  return [];
}

function getPaginationMeta(payload: unknown): PaginationMeta {
  const record = asRecord(payload);
  const pagination = readNestedRecord(record, ['pagination', 'meta', 'pageInfo', 'page_info']);

  return {
    currentPage:
      readNumber(pagination, ['page', 'currentPage', 'current_page']) ??
      readNumber(record, ['page', 'currentPage', 'current_page']),
    nextPage:
      readNumber(pagination, ['nextPage', 'next_page']) ??
      readNumber(record, ['nextPage', 'next_page']),
    totalPages:
      readNumber(pagination, ['totalPages', 'total_pages', 'pageCount']) ??
      readNumber(record, ['totalPages', 'total_pages', 'pageCount']),
    totalItems:
      readNumber(pagination, ['total', 'totalItems', 'total_items', 'count']) ??
      readNumber(record, ['total', 'totalItems', 'total_items', 'count']),
    hasMore:
      readBoolean(pagination, ['hasMore', 'has_more']) ??
      readBoolean(record, ['hasMore', 'has_more']),
  };
}

function shouldFetchNextPage(
  meta: PaginationMeta,
  currentPage: number,
  batchSize: number,
  collectedCount: number
): boolean {
  if (meta.hasMore !== null) {
    return meta.hasMore;
  }

  if (meta.nextPage !== null) {
    return meta.nextPage > currentPage;
  }

  if (meta.totalPages !== null) {
    return currentPage < meta.totalPages;
  }

  if (meta.totalItems !== null) {
    return collectedCount < meta.totalItems;
  }

  return batchSize === PAGE_SIZE;
}

function normalizePageDetail(payload: unknown, fallbackPostCount: number): NormalizedPageDetail {
  const root = asRecord(payload);
  const record = Object.keys(readNestedRecord(root, ['page', 'data', 'item'])).length
    ? readNestedRecord(root, ['page', 'data', 'item'])
    : root;
  const stats = readNestedRecord(root, ['stats', 'summary', 'metrics']);

  return {
    id: String(record.id ?? root.id ?? ''),
    pageName: readString(record, ['pageName', 'page_name', 'name', 'title']),
    pageUrl: readString(record, ['pageUrl', 'page_url', 'url']),
    followerCount:
      readNumber(record, ['followerCount', 'followers', 'follower_count', 'fanCount', 'fan_count']) ??
      readNumber(stats, ['followerCount', 'followers', 'follower_count']),
    totalPosts:
      readNumber(record, ['totalPosts', 'total_posts', 'postsCount', 'posts_count', 'postCount', 'post_count']) ??
      readNumber(stats, ['totalPosts', 'total_posts', 'postsCount', 'posts_count']) ??
      fallbackPostCount,
    lastScanAt:
      readString(record, ['lastScanAt', 'lastScannedAt', 'last_scan_at', 'updatedAt', 'updated_at']) ??
      readString(stats, ['lastScanAt', 'lastScannedAt', 'last_scan_at']),
    status: readString(record, ['status', 'scanStatus', 'scan_status']),
  };
}

function dedupePosts(posts: NormalizedPost[]): NormalizedPost[] {
  const seen = new Map<string, NormalizedPost>();

  for (const post of posts) {
    const key = post.id || post.postUrl || `${post.postedAt}-${post.caption}`;
    if (!key) {
      continue;
    }

    if (!seen.has(key)) {
      seen.set(key, post);
    }
  }

  return Array.from(seen.values());
}

async function fetchAllPosts(pageId: string): Promise<{ posts: NormalizedPost[]; error: string | null }> {
  const collected: NormalizedPost[] = [];
  let currentPage = 1;

  while (currentPage <= MAX_PAGE_FETCHES) {
    const response = await fetchPagePosts(pageId, {
      page: currentPage,
      limit: PAGE_SIZE,
      sortBy: 'postedAt',
      sortOrder: 'desc',
    });

    if (!response.success) {
      return {
        posts: dedupePosts(collected),
        error: response.error || 'Failed to load page posts',
      };
    }

    const batch = getPostsPayload(response.data).map((item) => normalizeOrganicViralPost(item));
    collected.push(...batch);

    const pagination = getPaginationMeta(response.data);
    if (!shouldFetchNextPage(pagination, currentPage, batch.length, collected.length) || batch.length === 0) {
      break;
    }

    currentPage += 1;
  }

  return {
    posts: dedupePosts(collected),
    error: null,
  };
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-[var(--color-text-secondary)]">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
      <span>{label}</span>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div className="surface p-5">
      <p className="text-sm text-[var(--color-text-muted)]">{label}</p>
      <p
        className={`mt-2 font-display text-3xl font-medium tabular-nums ${
          accent ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-primary)]'
        }`}
      >
        {value}
      </p>
      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">{hint}</p>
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
  action?: React.ReactNode;
}) {
  return (
    <div className="surface px-6 py-16 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-surface-2)] text-[var(--color-primary)]">
        <IconGrid className="h-6 w-6" />
      </div>
      <h2 className="mt-5 font-display text-2xl font-medium text-[var(--color-text-primary)]">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--color-text-secondary)]">{description}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const toneClass =
    normalized.includes('error') || normalized.includes('failed')
      ? 'bg-[var(--color-error-subtle)] text-[var(--color-error)]'
      : normalized.includes('pending') || normalized.includes('queued')
        ? 'bg-[var(--color-warning-subtle)] text-[var(--color-warning)]'
        : 'bg-[var(--color-success-subtle)] text-[var(--color-success)]';

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${toneClass}`}>
      {formatLabel(status)}
      {toneClass.includes('success') ? (
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m5 13 4 4L19 7" />
        </svg>
      ) : null}
    </span>
  );
}

function PostCard({
  post,
  onSelect,
}: {
  post: NormalizedPost;
  onSelect: (post: NormalizedPost) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(post)}
      className="group flex h-full flex-col rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-border)] hover:bg-[var(--color-surface-2)]"
    >
      <div className="relative overflow-hidden rounded-2xl border border-[var(--color-border-subtle)] bg-[radial-gradient(circle_at_top,_rgba(245,183,73,0.22),_transparent_48%),linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.01))]">
        <div className="aspect-[4/5] w-full">
          {post.thumbnailUrl ? (
            <img
              src={post.thumbnailUrl}
              alt={truncate(post.caption, 48)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full items-center justify-center px-6 text-center">
              <div>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-black/25 text-[var(--color-primary)]">
                  {post.isVideo ? <IconPlay className="h-7 w-7" /> : <IconGrid className="h-7 w-7" />}
                </div>
                <p className="mt-4 text-sm font-medium text-[var(--color-text-primary)]">
                  {formatLabel(post.postType)}
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">Media preview unavailable</p>
              </div>
            </div>
          )}
        </div>

        {post.isVideo ? (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/25 to-transparent px-3 py-3">
            <span className="rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold text-white">
              {post.postType === 'reel' ? 'Reel' : 'Video'}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white shadow-lg">
              <IconPlay className="h-4 w-4" />
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col px-1 pb-1 pt-4">
        <p className="line-clamp-2 min-h-[3.25rem] text-sm font-medium leading-6 text-[var(--color-text-primary)]">
          {post.caption || 'No caption available'}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-sm text-[var(--color-text-secondary)]">
          <Metric label="Likes" value={formatCount(post.likesCount)} icon={<IconThumb className="h-4 w-4" />} />
          <Metric
            label="Comments"
            value={formatCount(post.commentsCount)}
            icon={<IconChat className="h-4 w-4" />}
          />
          <Metric label="Shares" value={formatCount(post.sharesCount)} icon={<IconShare className="h-4 w-4" />} />
          <Metric label="Viral" value={formatScore(post.viralScore)} icon={<IconFire className="h-4 w-4" />} />
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
          <IconCalendar className="h-4 w-4" />
          <span>{formatDate(post.postedAt)}</span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-xs text-[var(--color-text-muted)]">Status:</span>
            <StatusBadge status={post.status} />
          </div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-text-muted)]">
            {formatLabel(post.postType)}
          </span>
        </div>
      </div>
    </button>
  );
}

function PostListRow({
  post,
  onSelect,
}: {
  post: NormalizedPost;
  onSelect: (post: NormalizedPost) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(post)}
      className="group flex w-full flex-col gap-4 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-4 text-left transition-colors hover:border-[var(--color-border)] hover:bg-[var(--color-surface-2)] md:flex-row md:items-center"
    >
      <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] md:w-40">
        {post.thumbnailUrl ? (
          <img
            src={post.thumbnailUrl}
            alt={truncate(post.caption, 48)}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[var(--color-text-secondary)]">
            {post.isVideo ? <IconPlay className="h-7 w-7" /> : <IconGrid className="h-7 w-7" />}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={post.status} />
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-text-muted)]">
            {formatLabel(post.postType)}
          </span>
        </div>
        <p className="mt-3 text-base font-medium text-[var(--color-text-primary)]">{truncate(post.caption, 180)}</p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm text-[var(--color-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <IconThumb className="h-4 w-4" />
            {formatCount(post.likesCount)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <IconChat className="h-4 w-4" />
            {formatCount(post.commentsCount)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <IconShare className="h-4 w-4" />
            {formatCount(post.sharesCount)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--color-primary)]">
            <IconFire className="h-4 w-4" />
            {formatScore(post.viralScore)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--color-text-muted)]">
            <IconCalendar className="h-4 w-4" />
            {formatDate(post.postedAt)}
          </span>
        </div>
      </div>

      <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
        Open
        <IconExternal className="h-4 w-4" />
      </div>
    </button>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[var(--color-text-muted)]">{icon}</span>
      <span className="sr-only">{label}</span>
      <span className="font-medium text-[var(--color-text-primary)]">{value}</span>
    </div>
  );
}

function MetricPanel({
  label,
  value,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] p-4">
      <div className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
        <span className={accent ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'}>{icon}</span>
        {label}
      </div>
      <p
        className={`mt-2 text-2xl font-semibold tabular-nums ${
          accent ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-primary)]'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function getVelocityToneClasses(value: NormalizedPost['analysis']['velocity']): string {
  switch (value) {
    case 'green':
      return 'bg-[var(--color-success-subtle)] text-[var(--color-success)]';
    case 'yellow':
      return 'bg-[var(--color-warning-subtle)] text-[var(--color-warning)]';
    default:
      return 'bg-[var(--color-error-subtle)] text-[var(--color-error)]';
  }
}

function renderAnalysisPanel(post: NormalizedPost, key: AnalysisKey): React.ReactNode {
  switch (key) {
    case 'dna':
      return (
        <div className="space-y-3">
          <span className="inline-flex rounded-full bg-[var(--color-primary-subtle)] px-3 py-1.5 text-sm font-semibold text-[var(--color-primary)]">
            {post.analysis.dnaBadge}
          </span>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Content archetype inferred from the caption, format, and engagement profile.
          </p>
        </div>
      );
    case 'velocity':
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex rounded-full px-3 py-1.5 text-sm font-semibold ${getVelocityToneClasses(post.analysis.velocity)}`}>
              {post.analysis.velocityLabel}
            </span>
            <span className="text-sm text-[var(--color-text-secondary)]">
              Score {post.analysis.velocityScore.toFixed(2)}
            </span>
          </div>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Normalized momentum estimate for how quickly this post is compounding engagement.
          </p>
        </div>
      );
    case 'mirrors':
      return (
        <div className="space-y-3">
          <p className="text-3xl font-semibold text-[var(--color-text-primary)]">
            {formatCount(post.analysis.mirrorsCount)}
          </p>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Estimated remixes, reposts, or mirrored creative variants associated with this content shape.
          </p>
        </div>
      );
    case 'sound':
      return (
        <div className="space-y-3">
          <p className="text-2xl font-semibold text-[var(--color-text-primary)]">
            {post.analysis.soundGenre}
          </p>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Audio classification derived from post type, media state, and language cues.
          </p>
        </div>
      );
    case 'halfLife':
      return (
        <div className="space-y-3">
          <p className="text-3xl font-semibold text-[var(--color-text-primary)]">
            {post.analysis.halfLifeHours !== null ? `${Math.round(post.analysis.halfLifeHours)} hours` : 'Unavailable'}
          </p>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Estimated decay window before engagement velocity meaningfully cools off.
          </p>
        </div>
      );
    case 'sentiment':
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-2xl font-semibold text-[var(--color-text-primary)]">
              {post.analysis.sentiment.label}
            </span>
            <span className="text-sm text-[var(--color-text-secondary)]">
              Score {post.analysis.sentiment.score.toFixed(2)}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricPanel label="Positive" value={`${post.analysis.sentiment.positive}%`} icon={<IconThumb className="h-4 w-4" />} />
            <MetricPanel label="Neutral" value={`${post.analysis.sentiment.neutral}%`} icon={<IconGrid className="h-4 w-4" />} />
            <MetricPanel label="Negative" value={`${post.analysis.sentiment.negative}%`} icon={<IconClose className="h-4 w-4" />} />
          </div>
        </div>
      );
    case 'hook':
      return (
        <div className="space-y-3">
          <span className="inline-flex rounded-full bg-[var(--color-primary)]/10 px-3 py-1.5 text-sm font-semibold text-[var(--color-primary)]">
            {post.analysis.hookBadge}
          </span>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Opening pattern classification based on the first caption cues and urgency markers.
          </p>
        </div>
      );
    case 'geo':
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            {post.analysis.geoFlags.map((geo) => (
              <div
                key={`${post.id}-${geo.code}`}
                className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] px-4 py-3"
              >
                <p className="text-xl">{geo.emoji}</p>
                <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">{geo.label}</p>
              </div>
            ))}
          </div>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Geographic signals inferred from markets, references, and explicit country tags.
          </p>
        </div>
      );
    case 'hashtags':
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-2xl">{post.analysis.hashtags.icon}</span>
            <span className="text-2xl font-semibold text-[var(--color-text-primary)]">
              {post.analysis.hashtags.label}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {post.analysis.hashtags.tags.length > 0 ? (
              post.analysis.hashtags.tags.map((tag) => (
                <span
                  key={`${post.id}-${tag}`}
                  className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] px-3 py-1 text-sm text-[var(--color-text-secondary)]"
                >
                  {tag}
                </span>
              ))
            ) : (
              <span className="text-sm text-[var(--color-text-secondary)]">No hashtags extracted</span>
            )}
          </div>
        </div>
      );
    case 'timing':
      return (
        <div className="space-y-3">
          <p className="text-2xl font-semibold text-[var(--color-text-primary)]">
            {post.analysis.timing.label}
          </p>
          <p className="text-sm text-[var(--color-text-secondary)]">{post.analysis.timing.window}</p>
          <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
            Publish window bucket used to interpret likely timing lift for this post.
          </p>
        </div>
      );
    default:
      return null;
  }
}

function PostModal({
  post,
  onClose,
}: {
  post: NormalizedPost;
  onClose: () => void;
}) {
  const rawPlaybackUrl = post.videoUrl || post.downloadUrl || null;
  // Only use direct video URLs (R2/CDN) in <video> tag; FB page URLs need iframe embed
  const isFbUrl = rawPlaybackUrl?.includes('facebook.com') || rawPlaybackUrl?.includes('fb.watch');
  const playbackUrl = isFbUrl ? null : rawPlaybackUrl;
  const fbEmbedUrl = isFbUrl ? rawPlaybackUrl : (post.postUrl?.includes('facebook.com') ? post.postUrl : null);
  const [activeAnalysisTab, setActiveAnalysisTab] = useState<AnalysisKey>('dna');

  useEffect(() => {
    setActiveAnalysisTab('dna');
  }, [post.id, post.postedAt]);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm">
      <div className="min-h-screen px-4 py-6 lg:px-8 lg:py-10">
        <div className="mx-auto flex w-full max-w-6xl flex-col rounded-[28px] border border-[var(--color-border)] bg-[var(--color-surface-1)] shadow-[var(--shadow-lg)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] px-5 py-4 lg:px-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-text-muted)]">
                Post Detail
              </p>
              <h2 className="mt-1 font-display text-2xl font-medium text-[var(--color-text-primary)]">
                {formatLabel(post.postType)}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[var(--color-border-subtle)] p-3 text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text-primary)]"
            >
              <span className="sr-only">Close modal</span>
              <IconClose className="h-5 w-5" />
            </button>
          </div>

          <div className="grid gap-8 px-5 py-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)] lg:px-8 lg:py-8">
            <div className="space-y-4">
              <div className="overflow-hidden rounded-[24px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)]">
                {post.isVideo && playbackUrl ? (
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    poster={post.thumbnailUrl || undefined}
                    className="aspect-video w-full bg-black"
                    src={playbackUrl}
                  >
                    Your browser does not support the video tag.
                  </video>
                ) : post.isVideo && fbEmbedUrl ? (
                  <div className="relative aspect-video w-full bg-black">
                    <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
                      {post.thumbnailUrl && (
                        <img src={post.thumbnailUrl} alt={truncate(post.caption, 72)} className="absolute inset-0 h-full w-full object-cover opacity-30" />
                      )}
                      <div className="relative z-10 text-center">
                        <a
                          href={fbEmbedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 text-white backdrop-blur-sm transition-all hover:border-white/40 hover:bg-white/20"
                        >
                          <IconPlay className="h-8 w-8" />
                          <span className="text-lg font-medium">Watch on Facebook</span>
                        </a>
                        <p className="mt-3 text-sm text-white/60">Video will open in a new tab</p>
                      </div>
                    </div>
                  </div>
                ) : post.thumbnailUrl ? (
                  <img src={post.thumbnailUrl} alt={truncate(post.caption, 72)} className="w-full object-cover" />
                ) : (
                  <div className="flex aspect-video items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(245,183,73,0.18),_transparent_48%)] text-[var(--color-text-secondary)]">
                    <div className="text-center">
                      {post.isVideo ? <IconPlay className="mx-auto h-10 w-10" /> : <IconGrid className="mx-auto h-10 w-10" />}
                      <p className="mt-4 text-sm font-medium">Media preview unavailable</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-[24px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={post.status} />
                  <span className="rounded-full bg-[var(--color-surface-3)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-text-secondary)]">
                    {formatLabel(post.postType)}
                  </span>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-[var(--color-text-primary)]">
                  {post.caption || 'No caption available'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <MetricPanel label="Likes" value={formatCount(post.likesCount)} icon={<IconThumb className="h-4 w-4" />} />
                <MetricPanel
                  label="Comments"
                  value={formatCount(post.commentsCount)}
                  icon={<IconChat className="h-4 w-4" />}
                />
                <MetricPanel label="Shares" value={formatCount(post.sharesCount)} icon={<IconShare className="h-4 w-4" />} />
                <MetricPanel
                  label="Viral Score"
                  value={formatScore(post.viralScore)}
                  icon={<IconFire className="h-4 w-4" />}
                  accent
                />
              </div>

              <div className="rounded-[24px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] p-5">
                <p className="text-sm font-medium text-[var(--color-text-secondary)]">Posted</p>
                <p className="mt-2 text-lg font-semibold text-[var(--color-text-primary)]">
                  {formatDate(post.postedAt, true)}
                </p>

                <div className="mt-5 flex flex-wrap gap-3">
                  {post.postUrl ? (
                    <a
                      href={post.postUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-primary"
                    >
                      Open on Facebook
                      <IconExternal className="h-4 w-4" />
                    </a>
                  ) : null}

                  {post.downloadUrl ? (
                    <a
                      href={post.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      download
                      className="btn btn-secondary"
                    >
                      Download
                    </a>
                  ) : null}
                </div>

                {post.isVideo && !playbackUrl && !fbEmbedUrl ? (
                  <p className="mt-4 text-sm text-[var(--color-text-muted)]">
                    No playable source was returned for this post. Use the Facebook link to inspect the original post.
                  </p>
                ) : null}
              </div>

              <div className="rounded-[24px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[var(--color-text-secondary)]">Analysis</p>
                    <p className="mt-1 text-lg font-semibold text-[var(--color-text-primary)]">
                      10 normalized viral intelligence panels
                    </p>
                  </div>
                  <div className="rounded-full bg-[var(--color-surface-3)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                    {ANALYSIS_DEFINITIONS.length} tabs
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {ANALYSIS_DEFINITIONS.map((definition) => {
                    const isActive = definition.key === activeAnalysisTab;

                    return (
                      <button
                        key={definition.key}
                        type="button"
                        onClick={() => setActiveAnalysisTab(definition.key)}
                        className={`rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
                          isActive
                            ? 'bg-[var(--color-primary)] text-[var(--color-text-inverted)]'
                            : 'bg-[var(--color-surface-1)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {definition.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                        Active panel
                      </p>
                      <h3 className="mt-1 text-xl font-semibold text-[var(--color-text-primary)]">
                        {ANALYSIS_DEFINITIONS.find((definition) => definition.key === activeAnalysisTab)?.label}
                      </h3>
                    </div>
                    <span className="rounded-full bg-[var(--color-surface-2)] px-3 py-1 text-xs text-[var(--color-text-secondary)]">
                      {ANALYSIS_DEFINITIONS.find((definition) => definition.key === activeAnalysisTab)?.shortLabel}
                    </span>
                  </div>

                  {renderAnalysisPanel(post, activeAnalysisTab)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function OrganicViralPageDetailInner() {
  const searchParams = useSearchParams();
  const pageId = searchParams.get('id') || '';
  const postId = searchParams.get('postId') || '';
  const [pageDetail, setPageDetail] = useState<NormalizedPageDetail | null>(null);
  const [pageStats, setPageStats] = useState<PageStatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [posts, setPosts] = useState<NormalizedPost[]>([]);
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [contentTypeFilter, setContentTypeFilter] = useState<ContentTypeFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [sortBy, setSortBy] = useState<SortKey>('viralScore');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [postTypeFilter, setPostTypeFilter] = useState<PostTypeFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minViralScore, setMinViralScore] = useState('');
  const [selectedPost, setSelectedPost] = useState<NormalizedPost | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);

  const handleCloseModal = useCallback(() => {
    setSelectedPost(null);
  }, []);

  const handleSelectPost = useCallback((post: NormalizedPost) => {
    setSelectedPost(post);
  }, []);

  const loadPageData = useCallback(async () => {
    if (!pageId) {
      setError('Missing page ID');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    const [detailResponse, postsResponse] = await Promise.all([
      fetchPageDetail(pageId),
      fetchAllPosts(pageId),
    ]);

    if (!detailResponse.success) {
      setPageDetail(null);
      setPosts([]);
      setError(detailResponse.error || 'Failed to load page details');
      setIsLoading(false);
      return;
    }

    if (postsResponse.error) {
      setError(postsResponse.error);
    }

    setPosts(postsResponse.posts);
    setPageDetail(normalizePageDetail(detailResponse.data, postsResponse.posts.length));
    setIsLoading(false);
  }, [pageId]);

  const handleScanNow = useCallback(async () => {
    setIsScanning(true);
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
      setScanFeedback(response.error || 'Failed to queue scan');
    }

    setIsScanning(false);
  }, []);

  const handleResetFilters = useCallback(() => {
    setPostTypeFilter('all');
    setDateFrom('');
    setDateTo('');
    setMinViralScore('');
  }, []);

  useEffect(() => {
    void loadPageData();
  }, [loadPageData]);

  useEffect(() => {
    if (!pageDetail?.id) {
      setPageStats(null);
      setStatsLoading(false);
      return;
    }

    let cancelled = false;
    setPageStats(null);
    setStatsLoading(true);

    fetchPageStats(pageDetail.id)
      .then((stats) => {
        if (!cancelled && stats) {
          setPageStats(stats);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setStatsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pageDetail?.id]);

  useEffect(() => {
    if (!postId || posts.length === 0) {
      return;
    }

    const matchingPost = posts.find((post) => post.id === postId);

    if (matchingPost) {
      setSelectedPost(matchingPost);
    }
  }, [postId, posts]);

  useEffect(() => {
    if (!selectedPost) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedPost(null);
      }
    };

    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedPost]);

  const minimumScore = Number(minViralScore);
  const minimumScoreFilter = Number.isFinite(minimumScore) && minViralScore.trim() !== '' ? minimumScore : null;
  const viralThreshold =
    minimumScoreFilter !== null && minimumScoreFilter > 0 ? minimumScoreFilter : DEFAULT_VIRAL_THRESHOLD;

  const filteredPosts = posts.filter((post) => {
    if (dateRange !== 'all' && post.postedAt) {
      const postDate = new Date(post.postedAt);
      const now = new Date();
      const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
      const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

      if (postDate < cutoff) {
        return false;
      }
    }

    if (contentTypeFilter !== 'all' && post.postType?.toLowerCase() !== contentTypeFilter) {
      return false;
    }

    return true;
  }).slice().sort((left, right) => {
    if (sortBy === 'postedAt') {
      const leftValue = getDateValue(left.postedAt) ?? 0;
      const rightValue = getDateValue(right.postedAt) ?? 0;
      return sortOrder === 'asc' ? leftValue - rightValue : rightValue - leftValue;
    }

    const leftValue = left[sortBy];
    const rightValue = right[sortBy];
    return sortOrder === 'asc' ? leftValue - rightValue : rightValue - leftValue;
  });

  const explorerFilteredPosts = posts.filter((post) => {
    const normalizedType = post.postType.toLowerCase();
    const matchesType =
      postTypeFilter === 'all' ||
      normalizedType === postTypeFilter ||
      (postTypeFilter === 'video' && normalizedType === 'reel');
    const postedAt = getDateValue(post.postedAt);
    const matchesFrom =
      !dateFrom || (postedAt !== null && postedAt >= Date.parse(`${dateFrom}T00:00:00`));
    const matchesTo =
      !dateTo || (postedAt !== null && postedAt <= Date.parse(`${dateTo}T23:59:59`));
    const matchesScore = minimumScoreFilter === null || post.viralScore >= minimumScoreFilter;

    return matchesType && matchesFrom && matchesTo && matchesScore;
  });

  const sortedPosts = explorerFilteredPosts.slice().sort((left, right) => {
    if (sortBy === 'postedAt') {
      const leftValue = getDateValue(left.postedAt) ?? 0;
      const rightValue = getDateValue(right.postedAt) ?? 0;
      return sortOrder === 'asc' ? leftValue - rightValue : rightValue - leftValue;
    }

    const leftValue = left[sortBy];
    const rightValue = right[sortBy];
    return sortOrder === 'asc' ? leftValue - rightValue : rightValue - leftValue;
  });

  const totalLikes = explorerFilteredPosts.reduce((sum, post) => sum + post.likesCount, 0);
  const averageEngagement =
    explorerFilteredPosts.length > 0
      ? explorerFilteredPosts.reduce(
          (sum, post) => sum + post.likesCount + post.commentsCount + post.sharesCount,
          0
        ) / explorerFilteredPosts.length
      : 0;
  const viralRate =
    explorerFilteredPosts.length > 0
      ? (
          explorerFilteredPosts.filter((post) => post.viralScore >= viralThreshold).length /
          explorerFilteredPosts.length
        ) * 100
      : 0;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-background)]">
        <Spinner label="Loading page intelligence..." />
      </div>
    );
  }

  if (!pageDetail) {
    return (
      <div className="space-y-6">
        <Link
          href="/dashboard/organic-viral"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-text-primary)]"
        >
          <IconArrowLeft className="h-4 w-4" />
          Back to Organic Viral Intelligence
        </Link>

        <EmptyState
          title="Page unavailable"
          description={error || 'We could not load this Facebook page. Try again or return to the monitored pages list.'}
          action={
            <button type="button" onClick={() => void loadPageData()} className="btn btn-primary">
              Retry
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-8">
      <header className="relative overflow-hidden rounded-[28px] border border-[var(--color-border)] bg-[linear-gradient(135deg,rgba(245,183,73,0.08),transparent_38%),linear-gradient(180deg,rgba(255,255,255,0.02),rgba(255,255,255,0.01))] p-6 shadow-[var(--shadow-md)] lg:p-8">
        <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(245,183,73,0.65),transparent)]" />
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="max-w-3xl">
            <Link
              href="/dashboard/organic-viral"
              className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-text-primary)]"
            >
              <IconArrowLeft className="h-4 w-4" />
              Back
            </Link>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl font-medium tracking-tight text-[var(--color-text-primary)] lg:text-4xl">
                {pageDetail.pageName || 'Facebook Page'}
              </h1>
              <StatusBadge status={pageDetail.status || 'active'} />
            </div>

            <div className="mt-4 flex flex-wrap gap-3 text-sm text-[var(--color-text-secondary)]">
              <div className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] px-4 py-2">
                {formatCount(pageDetail.followerCount)} followers
              </div>
              <div className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] px-4 py-2">
                {formatCount(pageDetail.totalPosts)} posts
              </div>
              <div className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] px-4 py-2">
                Last scan {formatDate(pageDetail.lastScanAt, true)}
              </div>
            </div>

            {pageDetail.pageUrl ? (
              <a
                href={pageDetail.pageUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-2 text-sm text-[var(--color-primary)] hover:text-[var(--color-primary-hover)]"
              >
                Open Facebook page
                <IconExternal className="h-4 w-4" />
              </a>
            ) : null}

            {scanFeedback ? (
              <div className="mt-5 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] px-4 py-3 text-sm text-[var(--color-text-secondary)]">
                {scanFeedback}
              </div>
            ) : null}

            {error ? (
              <div className="mt-5 rounded-2xl border border-[var(--color-error-subtle)] bg-[var(--color-error-subtle)] px-4 py-3 text-sm text-[var(--color-error)]">
                {error}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleScanNow}
              disabled={isScanning}
              className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isScanning ? 'Queueing...' : 'Scan Now'}
            </button>
            <button type="button" onClick={() => void loadPageData()} className="btn btn-secondary">
              Refresh
            </button>
          </div>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <StatCard label="Total Likes" value={formatCount(totalLikes)} hint="Across the current result set" />
        <StatCard
          label="Average Engagement"
          value={formatCount(Math.round(averageEngagement))}
          hint="Likes + comments + shares per post"
        />
        <StatCard
          label="Viral Rate"
          value={formatPercent(viralRate)}
          hint={`Posts scoring ${formatScore(viralThreshold)} or above`}
          accent
        />
      </section>

      <PageAnalyticsHeader
        pageName={pageDetail.pageName ?? null}
        followerCount={pageDetail.followerCount ?? null}
        stats={
          pageStats
            ? {
                totalPosts: pageStats.totalPosts,
                viralPosts: pageStats.viralPosts,
                avgEngagement: pageStats.avgEngagement,
                topContentType: pageStats.topContentType,
                lastScanAt: pageStats.lastScanAt,
                activeScanJob: pageStats.activeScanJob,
              }
            : null
        }
        loading={statsLoading}
        onScanNow={() => {
          if (pageDetail.id) {
            void handleScanNow();
          }
        }}
        scanInProgress={pageStats?.activeScanJob ?? false}
      />

      <div className="mt-4">
        <FilterBar
          dateRange={dateRange}
          contentType={contentTypeFilter}
          sortKey={sortBy}
          sortOrder={sortOrder}
          onDateRangeChange={setDateRange}
          onContentTypeChange={setContentTypeFilter}
          onSortChange={(key, order) => {
            setSortBy(key);
            setSortOrder(order);
          }}
        />
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => setViewMode('grid')}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            viewMode !== 'cards'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
          }`}
        >
          📋 Table
        </button>
        <button
          type="button"
          onClick={() => setViewMode('cards')}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            viewMode === 'cards'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
          }`}
        >
          🃏 Cards
        </button>
      </div>

      {viewMode === 'cards' ? (
        <div className="mt-4">
          <PostGrid
            posts={filteredPosts}
            loading={isLoading}
            onPostClick={(post) => {
              if (post.postUrl) {
                window.open(post.postUrl, '_blank');
              }
            }}
          />
        </div>
      ) : (
        <section className="surface p-5 lg:p-6">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-text-muted)]">
                Post Explorer
              </p>
              <h2 className="mt-2 font-display text-2xl font-medium text-[var(--color-text-primary)]">
                All scanned posts
              </h2>
              <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                Showing {sortedPosts.length} of {posts.length} loaded posts.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] p-1.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[var(--color-primary)] text-[var(--color-text-inverted)]'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[var(--color-primary)] text-[var(--color-text-inverted)]'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                List
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 border-t border-[var(--color-border-subtle)] pt-6 md:grid-cols-2 xl:grid-cols-6">
            <label className="flex flex-col gap-2 xl:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                Sort by
              </span>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortKey)}
                className="input"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                Order
              </span>
              <button
                type="button"
                onClick={() => setSortOrder((current) => (current === 'desc' ? 'asc' : 'desc'))}
                className="input flex items-center justify-between text-left"
              >
                <span>{sortOrder === 'desc' ? 'Descending' : 'Ascending'}</span>
                <IconSort className="h-4 w-4 text-[var(--color-text-muted)]" />
              </button>
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                Post type
              </span>
              <select
                value={postTypeFilter}
                onChange={(event) => setPostTypeFilter(event.target.value as PostTypeFilter)}
                className="input"
              >
                {POST_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {type === 'all' ? 'All types' : formatLabel(type)}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                From
              </span>
              <input
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
                className="input"
              />
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                To
              </span>
              <input
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
                className="input"
              />
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                Min viral score
              </span>
              <input
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={minViralScore}
                onChange={(event) => setMinViralScore(event.target.value)}
                placeholder="0.0"
                className="input"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-5 text-sm text-[var(--color-text-secondary)]">
            <p>Results update instantly as you change sort and filter controls.</p>
            <button type="button" onClick={handleResetFilters} className="btn btn-ghost px-0">
              Reset filters
            </button>
          </div>

          <div className="mt-6">
            {sortedPosts.length === 0 ? (
              <EmptyState
                title="No posts match these filters"
                description="Try widening the date range, lowering the viral score threshold, or switching the post type."
                action={
                  <button type="button" onClick={handleResetFilters} className="btn btn-primary">
                    Clear filters
                  </button>
                }
              />
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                {sortedPosts.map((post) => (
                  <PostCard key={post.id || post.postUrl || `${post.postedAt}-${post.caption}`} post={post} onSelect={handleSelectPost} />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {sortedPosts.map((post) => (
                  <PostListRow
                    key={post.id || post.postUrl || `${post.postedAt}-${post.caption}`}
                    post={post}
                    onSelect={handleSelectPost}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {selectedPost ? <PostModal post={selectedPost} onClose={handleCloseModal} /> : null}
    </div>
  );
}

function IconArrowLeft({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="m15 19-7-7 7-7" />
    </svg>
  );
}

function IconCalendar({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z"
      />
    </svg>
  );
}

function IconChat({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M8 10h8m-8 4h5m-8 7 1.8-3.6A8 8 0 1 1 20 12a8 8 0 0 1-8 8H5Z"
      />
    </svg>
  );
}

function IconClose({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M6 6 18 18M18 6 6 18" />
    </svg>
  );
}

function IconExternal({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M13.5 6H19m0 0v5.5M19 6 10 15m6 4H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"
      />
    </svg>
  );
}

function IconFire({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M12 3c1.5 2 2.3 3.5 2.3 5A3.3 3.3 0 0 1 11 11.3C9.8 10.2 9 8.7 9 7c0-.7.1-1.5.4-2.4C6.7 6.5 5 9.2 5 12.4 5 17 8.2 21 12 21s7-4 7-8.6c0-3-1.7-5.6-4.3-7.4.2.7.3 1.4.3 2.1 0 2.3-1.1 4.2-3 5.7"
      />
    </svg>
  );
}

function IconGrid({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z"
      />
    </svg>
  );
}

function IconPlay({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <path d="M8 6.8v10.4c0 .8.9 1.3 1.6.9l8-5.2a1.05 1.05 0 0 0 0-1.8l-8-5.2A1.06 1.06 0 0 0 8 6.8Z" />
    </svg>
  );
}

function IconShare({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M7 12 17 5m0 0v5m0-5h-5M17 19l-10-7m0 0 10-7"
      />
    </svg>
  );
}

function IconSort({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7h8M8 12h5m-5 5h2" />
    </svg>
  );
}

function IconThumb({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M14 9V5.5A2.5 2.5 0 0 0 11.5 3L7 10v11h9.3a2 2 0 0 0 2-1.6l1.4-7A2 2 0 0 0 17.8 10H14ZM7 10H4v11h3V10Z"
      />
    </svg>
  );
}

// Default export wraps with Suspense for useSearchParams compatibility in static export
export default function OrganicViralPageDetail() {
  return (
    <Suspense fallback={<div className="flex h-96 items-center justify-center text-[var(--color-text-secondary)]">Loading...</div>}>
      <OrganicViralPageDetailInner />
    </Suspense>
  );
}
