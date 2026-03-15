'use client';

import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { NormalizedPost } from '@/lib/organic-viral-normalized';

const COMPACT_NUMBER_FORMATTER = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

type CopyState = 'idle' | 'copied' | 'error';

interface ContentTypeMeta {
  icon: string;
  label: string;
}

interface ViralBadgeMeta {
  className: string;
  label: string;
}

export interface PostCardProps {
  post: NormalizedPost;
  onClick?: (post: NormalizedPost) => void;
  loading?: boolean;
}

function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  return COMPACT_NUMBER_FORMATTER.format(value);
}

function getContentTypeMeta(postType: string): ContentTypeMeta {
  switch (postType.trim().toLowerCase()) {
    case 'reel':
    case 'video':
      return { icon: '🎬', label: 'Reel' };
    case 'photo':
      return { icon: '📸', label: 'Photo' };
    case 'link':
      return { icon: '🔗', label: 'Link' };
    case 'text':
    case 'post':
    default:
      return { icon: '📝', label: 'Text' };
  }
}

function getViralBadgeMeta(score: number): ViralBadgeMeta {
  if (score >= 80) {
    return {
      className: 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20',
      label: '🟢 Hot',
    };
  }

  if (score >= 40) {
    return {
      className: 'bg-amber-100 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20',
      label: '🟡 Warm',
    };
  }

  return {
    className: 'bg-gray-100 text-gray-700 ring-1 ring-gray-200 dark:bg-gray-500/15 dark:text-gray-300 dark:ring-gray-500/20',
    label: '🔴 Cool',
  };
}

function ThumbnailPlaceholder({
  icon,
  label,
  isVideo,
}: {
  icon: string;
  label: string;
  isVideo: boolean;
}) {
  return (
    <div className="relative flex h-full w-full items-center justify-center bg-gray-200 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="text-4xl" aria-hidden="true">
          {icon}
        </span>
        <span className="text-xs font-medium uppercase tracking-[0.18em]">{label}</span>
      </div>
      {isVideo ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-lg text-white shadow-lg">
            ▶
          </span>
        </div>
      ) : null}
    </div>
  );
}

function PostCardSkeleton() {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="aspect-[4/5] animate-pulse bg-gray-200 dark:bg-gray-800" />
      <div className="space-y-4 p-4">
        <div className="h-5 w-20 animate-pulse rounded-full bg-gray-200 dark:bg-gray-800" />
        <div className="space-y-2">
          <div className="h-4 w-full animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
        </div>
        <div className="flex gap-3">
          <div className="h-4 flex-1 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-4 flex-1 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-4 flex-1 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
        </div>
        <div className="flex gap-2">
          <div className="h-8 flex-1 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800" />
        </div>
      </div>
    </article>
  );
}

export function PostCard({ post, onClick, loading = false }: PostCardProps) {
  const [hasImageError, setHasImageError] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>('idle');

  useEffect(() => {
    setHasImageError(false);
    setCopyState('idle');
  }, [post.id, post.thumbnailUrl, post.postUrl]);

  useEffect(() => {
    if (copyState !== 'copied') {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setCopyState('idle');
    }, 2000);

    return () => window.clearTimeout(timeoutId);
  }, [copyState]);

  if (loading) {
    return <PostCardSkeleton />;
  }

  const contentType = getContentTypeMeta(post.postType);
  const viralBadge = getViralBadgeMeta(post.viralScore);
  const showImage = Boolean(post.thumbnailUrl) && !hasImageError;
  const isInteractive = Boolean(onClick);

  const handleCardClick = () => {
    onClick?.(post);
  };

  const handleCardKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!isInteractive) {
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick?.(post);
    }
  };

  const handleCopy = async (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    if (!post.postUrl) {
      return;
    }

    try {
      await navigator.clipboard.writeText(post.postUrl);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  };

  return (
    <article
      className={[
        'group flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white transition hover:shadow-lg dark:border-gray-800 dark:bg-gray-900',
        isInteractive ? 'cursor-pointer' : '',
      ].join(' ')}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-gray-100 dark:bg-gray-950">
        {showImage ? (
          <img
            src={post.thumbnailUrl ?? ''}
            alt={post.caption || `${contentType.label} post thumbnail`}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            loading="lazy"
            onError={() => setHasImageError(true)}
          />
        ) : (
          <ThumbnailPlaceholder icon={contentType.icon} label={contentType.label} isVideo={post.isVideo} />
        )}

        {post.isVideo && showImage ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-lg text-white shadow-lg">
              ▶
            </span>
          </div>
        ) : null}

        <span
          className={`absolute left-3 top-3 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${viralBadge.className}`}
        >
          {viralBadge.label}
        </span>

        <span className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-lg text-white backdrop-blur-sm">
          <span aria-hidden="true">{contentType.icon}</span>
          <span className="sr-only">{contentType.label}</span>
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        <p
          className={[
            'line-clamp-2 min-h-[3rem] text-sm leading-6',
            post.caption ? 'font-medium text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400',
          ].join(' ')}
        >
          {post.caption || 'No caption'}
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-600 dark:text-gray-300">
          <span className="inline-flex items-center gap-1.5">❤️ {formatCompactNumber(post.likesCount)}</span>
          <span className="inline-flex items-center gap-1.5">💬 {formatCompactNumber(post.commentsCount)}</span>
          <span className="inline-flex items-center gap-1.5">🔄 {formatCompactNumber(post.sharesCount)}</span>
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2">
          {post.postUrl ? (
            <a
              href={post.postUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => event.stopPropagation()}
              className="text-xs font-medium text-blue-600 underline-offset-2 transition hover:underline dark:text-blue-400"
            >
              Open on FB
            </a>
          ) : null}

          {post.postUrl ? (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
            >
              {copyState === 'copied' ? 'Copied' : copyState === 'error' ? 'Copy failed' : 'Copy URL'}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export default PostCard;
