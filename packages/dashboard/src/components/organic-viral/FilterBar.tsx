'use client';

export type DateRange = 'all' | '7d' | '30d' | '90d';
export type ContentTypeFilter = 'all' | 'reel' | 'video' | 'photo' | 'text' | 'link';
export type SortKey = 'viralScore' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'postedAt';
export type SortOrder = 'asc' | 'desc';

export interface FilterBarProps {
  dateRange: DateRange;
  contentType: ContentTypeFilter;
  sortKey: SortKey;
  sortOrder: SortOrder;
  onDateRangeChange: (range: DateRange) => void;
  onContentTypeChange: (type: ContentTypeFilter) => void;
  onSortChange: (key: SortKey, order: SortOrder) => void;
}

const dateRangeOptions: Array<{ value: DateRange; label: string }> = [
  { value: 'all', label: 'All Time' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
];

const contentTypeOptions: Array<{ value: ContentTypeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'reel', label: '🎬 Reels' },
  { value: 'photo', label: '📸 Photos' },
  { value: 'video', label: '🎥 Videos' },
  { value: 'text', label: '📝 Text' },
  { value: 'link', label: '🔗 Links' },
];

const sortOptions: Array<{ value: SortKey; label: string }> = [
  { value: 'viralScore', label: 'Viral Score' },
  { value: 'likesCount', label: 'Likes' },
  { value: 'commentsCount', label: 'Comments' },
  { value: 'sharesCount', label: 'Shares' },
  { value: 'postedAt', label: 'Date Posted' },
];

const selectClassName =
  'h-9 rounded-full border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:focus:border-blue-400 dark:focus:ring-blue-900/40';

export function FilterBar({
  dateRange,
  contentType,
  sortKey,
  sortOrder,
  onDateRangeChange,
  onContentTypeChange,
  onSortChange,
}: FilterBarProps) {
  const nextSortOrder: SortOrder = sortOrder === 'asc' ? 'desc' : 'asc';

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 py-3 dark:border-gray-800">
      <label className="flex items-center gap-2">
        <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Date</span>
        <select
          value={dateRange}
          onChange={(event) => onDateRangeChange(event.target.value as DateRange)}
          className={selectClassName}
          aria-label="Filter by date range"
        >
          {dateRangeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        {contentTypeOptions.map((option) => {
          const isActive = option.value === contentType;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onContentTypeChange(option.value)}
              className={[
                'cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium transition',
                isActive
                  ? 'border border-blue-600 bg-blue-600 text-white'
                  : 'border border-gray-200 bg-gray-100 text-gray-600 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700',
              ].join(' ')}
              aria-pressed={isActive}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <label className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Sort</span>
          <select
            value={sortKey}
            onChange={(event) => onSortChange(event.target.value as SortKey, sortOrder)}
            className={selectClassName}
            aria-label="Sort posts by"
          >
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => onSortChange(sortKey, nextSortOrder)}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-sm text-gray-700 transition hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:focus:ring-blue-900/40"
          aria-label={`Toggle sort order to ${nextSortOrder === 'asc' ? 'ascending' : 'descending'}`}
          title={nextSortOrder === 'asc' ? 'Sort ascending' : 'Sort descending'}
        >
          {sortOrder === 'asc' ? '↑' : '↓'}
        </button>
      </div>
    </div>
  );
}

export default FilterBar;
