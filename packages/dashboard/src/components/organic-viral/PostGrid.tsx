'use client';

import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { VirtuosoGrid } from 'react-virtuoso';

import type { NormalizedPost } from '@/lib/organic-viral-normalized';

import PostCard from './PostCard';

export interface PostGridProps {
  posts: NormalizedPost[];
  loading?: boolean;
  onPostClick?: (post: NormalizedPost) => void;
}

const SKELETON_COUNT = 6;
const SKELETON_ITEMS = Array.from({ length: SKELETON_COUNT }, (_, index) => index);

function joinClasses(...classes: Array<string | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

const GridList = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<'div'>>(
  ({ className, ...props }, ref) => (
    <div
      {...props}
      ref={ref}
      className={joinClasses(
        'grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4 p-4',
        className,
      )}
    />
  ),
);

GridList.displayName = 'PostGridList';

function GridItem({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div {...props} className={joinClasses('min-w-0', className)} />;
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.75"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m1.85-5.15a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
    </svg>
  );
}

export function PostGrid({ posts, loading = false, onPostClick }: PostGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4 p-4">
        {SKELETON_ITEMS.map((index) => (
          <div
            key={index}
            className="h-80 rounded-2xl bg-gray-200 animate-pulse dark:bg-gray-800"
          />
        ))}
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-8 text-center text-gray-500 dark:text-gray-400">
        <SearchIcon className="h-10 w-10" />
        <p className="text-base font-medium">No posts found</p>
      </div>
    );
  }

  return (
    <VirtuosoGrid
      components={{
        Item: GridItem,
        List: GridList,
      }}
      data={posts}
      itemContent={(_index, post) => <PostCard post={post} onClick={onPostClick} />}
      useWindowScroll
    />
  );
}

export default PostGrid;
