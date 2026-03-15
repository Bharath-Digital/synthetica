'use client';

export default function PostCardSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
      {/* Thumbnail skeleton */}
      <div className="aspect-video bg-gray-200 dark:bg-gray-800" />
      
      {/* Content skeleton */}
      <div className="p-4 space-y-3">
        {/* Caption lines */}
        <div className="space-y-2">
          <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-full" />
          <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-3/4" />
        </div>
        
        {/* Engagement row */}
        <div className="flex gap-4">
          <div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-12" />
          <div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-12" />
          <div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-12" />
        </div>
        
        {/* Viral score badge */}
        <div className="flex justify-between items-center">
          <div className="h-6 bg-gray-200 dark:bg-gray-800 rounded-full w-20" />
          <div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-16" />
        </div>
      </div>
    </div>
  );
}

export { PostCardSkeleton };
