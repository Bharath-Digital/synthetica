'use client';

export interface PageStats {
  totalPosts: number;
  viralPosts: number;
  avgEngagement: number;
  topContentType: string;
  lastScanAt: string | null;
  activeScanJob: boolean;
}

export interface PageAnalyticsHeaderProps {
  pageName: string | null;
  followerCount: number | null;
  stats: PageStats | null;
  loading?: boolean;
  onScanNow?: () => void;
  scanInProgress?: boolean;
}

function formatCompactNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '-';
  }

  return new Intl.NumberFormat('en-US', {
    notation: value >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value);
}

function formatFollowerCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return 'Followers unavailable';
  }

  return `${formatCompactNumber(value)} followers`;
}

function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '-';
  }

  const normalized = value > 0 && value <= 1 ? value * 100 : value;
  return `${normalized.toFixed(1)}%`;
}

function formatViralPosts(viralPosts: number, totalPosts: number): string {
  if (!Number.isFinite(viralPosts) || !Number.isFinite(totalPosts) || totalPosts <= 0) {
    return `${formatCompactNumber(viralPosts)} (0%)`;
  }

  const percentage = Math.round((viralPosts / totalPosts) * 100);
  return `${formatCompactNumber(viralPosts)} (${percentage}%)`;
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

function getContentTypeMeta(value: string | null): { icon: string; label: string } {
  const normalized = (value || '').trim().toLowerCase();

  if (normalized.includes('reel') || normalized.includes('video')) {
    return { icon: '🎬', label: formatLabel(value) };
  }

  if (normalized.includes('carousel') || normalized.includes('album')) {
    return { icon: '🎠', label: formatLabel(value) };
  }

  if (normalized.includes('image') || normalized.includes('photo')) {
    return { icon: '🖼️', label: formatLabel(value) };
  }

  if (normalized.includes('story')) {
    return { icon: '⚡', label: formatLabel(value) };
  }

  if (normalized.includes('live')) {
    return { icon: '📡', label: formatLabel(value) };
  }

  if (normalized.includes('link')) {
    return { icon: '🔗', label: formatLabel(value) };
  }

  if (normalized.includes('text') || normalized.includes('status')) {
    return { icon: '✍️', label: formatLabel(value) };
  }

  return { icon: '🧩', label: formatLabel(value) };
}

function formatRelativeTime(value: string | null): string {
  if (!value) {
    return 'Not scanned yet';
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return 'Unknown';
  }

  const diffInSeconds = Math.round((timestamp - Date.now()) / 1000);
  const absoluteSeconds = Math.abs(diffInSeconds);

  if (absoluteSeconds < 45) {
    return 'just now';
  }

  const units: Array<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
    { unit: 'year', seconds: 31536000 },
    { unit: 'month', seconds: 2592000 },
    { unit: 'week', seconds: 604800 },
    { unit: 'day', seconds: 86400 },
    { unit: 'hour', seconds: 3600 },
    { unit: 'minute', seconds: 60 },
  ];

  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  for (const entry of units) {
    if (absoluteSeconds >= entry.seconds) {
      return formatter.format(Math.round(diffInSeconds / entry.seconds), entry.unit);
    }
  }

  return formatter.format(diffInSeconds, 'second');
}

function RefreshIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.024 8.976A5.983 5.983 0 0012 7a6 6 0 106 6m0-6V3m0 4h-4"
      />
    </svg>
  );
}

function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-20" cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" />
      <path
        className="opacity-90"
        d="M21 12a9 9 0 00-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StatCard({
  icon,
  label,
  value,
  toneClassName,
}: {
  icon: string;
  label: string;
  value: string;
  toneClassName: string;
}) {
  return (
    <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            {value}
          </p>
        </div>
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl shadow-sm ${toneClassName}`}
          aria-hidden="true"
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function LoadingCard() {
  return (
    <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-4">
      <div className="animate-pulse">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="h-4 w-24 rounded bg-[var(--color-surface-2)]" />
            <div className="mt-3 h-8 w-28 rounded bg-[var(--color-surface-2)]" />
          </div>
          <div className="h-11 w-11 rounded-xl bg-[var(--color-surface-2)]" />
        </div>
      </div>
    </div>
  );
}

export function PageAnalyticsHeader({
  pageName,
  followerCount,
  stats,
  loading = false,
  onScanNow,
  scanInProgress = false,
}: PageAnalyticsHeaderProps) {
  const contentType = getContentTypeMeta(stats?.topContentType ?? null);
  const isScanning = scanInProgress || Boolean(stats?.activeScanJob);
  const canScan = !loading && !isScanning && typeof onScanNow === 'function';

  if (loading) {
    return (
      <section className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-5 md:p-6">
        <div className="animate-pulse">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="h-10 w-56 rounded bg-[var(--color-surface-2)]" />
              <div className="mt-3 h-9 w-36 rounded-full bg-[var(--color-surface-2)]" />
            </div>
            <div className="h-11 w-36 rounded-xl bg-[var(--color-surface-2)]" />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <LoadingCard />
            <LoadingCard />
            <LoadingCard />
            <LoadingCard />
          </div>
          <div className="mt-5 h-4 w-40 rounded bg-[var(--color-surface-2)]" />
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-1)] p-5 md:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-medium tracking-tight text-[var(--color-text-primary)] lg:text-4xl">
              {pageName || 'Facebook Page'}
            </h1>
            <span className="inline-flex items-center rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] px-4 py-2 text-sm font-medium text-[var(--color-text-secondary)]">
              {formatFollowerCount(followerCount)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onScanNow}
          disabled={!canScan}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--color-text-inverted)] transition-colors hover:bg-[var(--color-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isScanning ? (
            <SpinnerIcon className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshIcon className="h-4 w-4" />
          )}
          <span>{isScanning ? 'Scanning...' : 'Scan Now'}</span>
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon="📊"
          label="Total Posts"
          value={formatCompactNumber(stats?.totalPosts ?? null)}
          toneClassName="bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
        />
        <StatCard
          icon="🔥"
          label="Viral Posts"
          value={formatViralPosts(stats?.viralPosts ?? 0, stats?.totalPosts ?? 0)}
          toneClassName="bg-[var(--color-warning-subtle)] text-[var(--color-warning)]"
        />
        <StatCard
          icon="📈"
          label="Avg Engagement"
          value={formatPercent(stats?.avgEngagement ?? null)}
          toneClassName="bg-[var(--color-success-subtle)] text-[var(--color-success)]"
        />
        <StatCard
          icon="🏆"
          label="Top Content Type"
          value={`${contentType.icon} ${contentType.label}`}
          toneClassName="bg-[var(--color-secondary)]/12 text-[var(--color-secondary)]"
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-[var(--color-text-secondary)]">
        <div className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-2)] px-4 py-2">
          Last scanned {formatRelativeTime(stats?.lastScanAt ?? null)}
        </div>
        {stats?.activeScanJob ? (
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--color-primary-subtle)] px-4 py-2 text-[var(--color-primary)]">
            <span className="h-2 w-2 rounded-full bg-[var(--color-primary)] animate-pulse" aria-hidden="true" />
            Active scan running
          </div>
        ) : null}
      </div>
    </section>
  );
}

export default PageAnalyticsHeader;
