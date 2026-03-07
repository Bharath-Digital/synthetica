'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

// ============================================================================
// Types
// ============================================================================

interface FatigueEntry {
  format: string;
  platform: string;
  fatigueScore: number;
  severity: 'critical' | 'high' | 'medium' | 'low';
  trending: 'increasing' | 'stable' | 'decreasing';
}

interface CulturalEvent {
  id: string;
  name: string;
  date: string;
  relevanceScore: number;
  region: string;
  adOpportunity: 'high' | 'medium' | 'low';
}

interface FormatPreference {
  format: string;
  segment: string;
  score: number;
}

// ============================================================================
// Mock Data
// ============================================================================

const FORMATS = ['video_short', 'video_long', 'static', 'carousel', 'interactive'];
const PLATFORMS = ['youtube', 'instagram', 'facebook', 'twitter', 'linkedin'];

const generateMockFatigueData = (): FatigueEntry[] => {
  const entries: FatigueEntry[] = [];
  const severities: FatigueEntry['severity'][] = ['critical', 'high', 'medium', 'low'];
  const trends: FatigueEntry['trending'][] = ['increasing', 'stable', 'decreasing'];

  for (const format of FORMATS) {
    for (const platform of PLATFORMS) {
      const fatigueScore = Math.floor(Math.random() * 80) + 10;
      let severity: FatigueEntry['severity'] = 'low';
      if (fatigueScore >= 70) severity = 'critical';
      else if (fatigueScore >= 50) severity = 'high';
      else if (fatigueScore >= 30) severity = 'medium';

      entries.push({
        format,
        platform,
        fatigueScore,
        severity,
        trending: trends[Math.floor(Math.random() * trends.length)]!,
      });
    }
  }

  return entries;
};

const mockCulturalEvents: CulturalEvent[] = [
  { id: '1', name: 'Holi', date: '2026-03-14', relevanceScore: 95, region: 'Pan-India', adOpportunity: 'high' },
  { id: '2', name: 'Ugadi', date: '2026-03-30', relevanceScore: 78, region: 'South India', adOpportunity: 'medium' },
  { id: '3', name: 'Gudi Padwa', date: '2026-03-30', relevanceScore: 72, region: 'Maharashtra', adOpportunity: 'medium' },
  { id: '4', name: 'Baisakhi', date: '2026-04-13', relevanceScore: 68, region: 'Punjab', adOpportunity: 'medium' },
  { id: '5', name: 'Eid ul-Fitr', date: '2026-03-20', relevanceScore: 88, region: 'Pan-India', adOpportunity: 'high' },
  { id: '6', name: 'Vishu', date: '2026-04-14', relevanceScore: 65, region: 'Kerala', adOpportunity: 'low' },
];

const generateMockFormatPreferences = (): FormatPreference[] => {
  const segments = ['18-24', '25-34', '35-44', '45-54', '55+'];
  const preferences: FormatPreference[] = [];

  for (const segment of segments) {
    for (const format of FORMATS) {
      preferences.push({
        format,
        segment,
        score: Math.floor(Math.random() * 60) + 40,
      });
    }
  }

  return preferences;
};

// ============================================================================
// Data Fetching Hook
// ============================================================================

interface AdReceptionData {
  fatigueEntries: FatigueEntry[];
  culturalEvents: CulturalEvent[];
  formatPreferences: FormatPreference[];
  isLoading: boolean;
  isRefreshing: boolean;
  isUsingMockData: boolean;
  selectedCategory: string;
}

function useAdReceptionData(): AdReceptionData & { setCategory: (cat: string) => void } {
  const [data, setData] = useState<AdReceptionData>({
    fatigueEntries: [],
    culturalEvents: mockCulturalEvents,
    formatPreferences: [],
    isLoading: true,
    isRefreshing: false,
    isUsingMockData: true,
    selectedCategory: 'beauty',
  });
  const isFirstFetch = useRef(true);

  const fetchData = useCallback(async () => {
    if (!isFirstFetch.current) {
      setData((prev) => ({ ...prev, isRefreshing: true }));
    }

    try {
      // Try to fetch from API
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'https://synthetica-api.ashwinsokke.workers.dev'}/api/v1/ad-reception/fatigue-map?category=${data.selectedCategory}`
      );

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          setData((prev) => ({
            ...prev,
            fatigueEntries: result.data.entries || generateMockFatigueData(),
            formatPreferences: generateMockFormatPreferences(),
            isLoading: false,
            isRefreshing: false,
            isUsingMockData: false,
          }));
          isFirstFetch.current = false;
          return;
        }
      }

      // Fall back to mock data
      setData((prev) => ({
        ...prev,
        fatigueEntries: generateMockFatigueData(),
        formatPreferences: generateMockFormatPreferences(),
        isLoading: false,
        isRefreshing: false,
        isUsingMockData: true,
      }));
    } catch {
      // Network error - use mock data
      setData((prev) => ({
        ...prev,
        fatigueEntries: generateMockFatigueData(),
        formatPreferences: generateMockFormatPreferences(),
        isLoading: false,
        isRefreshing: false,
        isUsingMockData: true,
      }));
    }

    isFirstFetch.current = false;
  }, [data.selectedCategory]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const setCategory = (cat: string) => {
    setData((prev) => ({ ...prev, selectedCategory: cat, isLoading: true }));
  };

  return { ...data, setCategory };
}

// ============================================================================
// Helper Functions
// ============================================================================

function getFatigueColor(score: number): string {
  if (score >= 70) return 'bg-[color:var(--color-error)]';
  if (score >= 50) return 'bg-[color:var(--color-warning)]';
  if (score >= 30) return 'bg-[color:var(--color-secondary)]';
  return 'bg-[color:var(--color-success)]';
}

function getFatigueTextColor(score: number): string {
  if (score >= 70) return 'text-[color:var(--color-error)]';
  if (score >= 50) return 'text-[color:var(--color-warning)]';
  if (score >= 30) return 'text-[color:var(--color-secondary)]';
  return 'text-[color:var(--color-success)]';
}

function formatFormatName(format: string): string {
  return format
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
  });
}

function daysUntil(dateStr: string): number {
  const now = new Date();
  const target = new Date(dateStr);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

// ============================================================================
// Components
// ============================================================================

function FatigueHeatmap({ entries }: { entries: FatigueEntry[] }) {
  // Group by format for rows
  const formatGroups = FORMATS.reduce(
    (acc, format) => {
      acc[format] = entries.filter((e) => e.format === format);
      return acc;
    },
    {} as Record<string, FatigueEntry[]>
  );

  return (
    <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
      <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-4">
        Fatigue Heatmap
      </h2>
      <p className="text-[color:var(--color-text-muted)] text-sm mb-6">
        Format x Platform fatigue levels. Higher scores indicate audience fatigue.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className="text-left py-3 px-2 text-[color:var(--color-text-secondary)] font-medium text-sm w-28">
                Format
              </th>
              {PLATFORMS.map((platform) => (
                <th
                  key={platform}
                  className="text-center py-3 px-2 text-[color:var(--color-text-secondary)] font-medium text-sm capitalize"
                >
                  {platform}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FORMATS.map((format) => (
              <tr
                key={format}
                className="border-t border-[color:var(--color-border-subtle)]"
              >
                <td className="py-3 px-2 text-[color:var(--color-text-primary)] text-sm font-medium">
                  {formatFormatName(format)}
                </td>
                {PLATFORMS.map((platform) => {
                  const entry = formatGroups[format]?.find(
                    (e) => e.platform === platform
                  );
                  const score = entry?.fatigueScore ?? 0;
                  const trending = entry?.trending ?? 'stable';

                  return (
                    <td key={platform} className="py-2 px-2 text-center">
                      <div
                        className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg ${getFatigueColor(
                          score
                        )}/20`}
                      >
                        <span
                          className={`font-semibold tabular-nums ${getFatigueTextColor(
                            score
                          )}`}
                        >
                          {score}
                        </span>
                        {trending === 'increasing' && (
                          <svg
                            className="w-3 h-3 text-[color:var(--color-error)]"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 15l7-7 7 7"
                            />
                          </svg>
                        )}
                        {trending === 'decreasing' && (
                          <svg
                            className="w-3 h-3 text-[color:var(--color-success)]"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 9l-7 7-7-7"
                            />
                          </svg>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-6 mt-6 pt-4 border-t border-[color:var(--color-border-subtle)]">
        <span className="text-[color:var(--color-text-muted)] text-xs">Fatigue Level:</span>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[color:var(--color-success)]" />
            <span className="text-xs text-[color:var(--color-text-secondary)]">Low (0-29)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[color:var(--color-secondary)]" />
            <span className="text-xs text-[color:var(--color-text-secondary)]">Medium (30-49)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[color:var(--color-warning)]" />
            <span className="text-xs text-[color:var(--color-text-secondary)]">High (50-69)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[color:var(--color-error)]" />
            <span className="text-xs text-[color:var(--color-text-secondary)]">Critical (70+)</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function CulturalCalendarSidebar({ events }: { events: CulturalEvent[] }) {
  const sortedEvents = [...events].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  return (
    <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
      <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-2">
        Cultural Calendar
      </h2>
      <p className="text-[color:var(--color-text-muted)] text-sm mb-4">
        Upcoming festivals and their ad relevance
      </p>

      <div className="space-y-3">
        {sortedEvents.map((event) => {
          const days = daysUntil(event.date);
          const isPast = days < 0;

          return (
            <div
              key={event.id}
              className={`p-4 rounded-xl border transition-colors duration-200 ${
                isPast
                  ? 'bg-[color:var(--color-surface-2)]/50 border-[color:var(--color-border-subtle)] opacity-60'
                  : 'bg-[color:var(--color-surface-2)] border-[color:var(--color-border)] hover:border-[color:var(--color-primary)]/30'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="font-medium text-[color:var(--color-text-primary)]">
                    {event.name}
                  </h3>
                  <p className="text-xs text-[color:var(--color-text-muted)]">
                    {event.region}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-medium ${
                    event.adOpportunity === 'high'
                      ? 'bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)]'
                      : event.adOpportunity === 'medium'
                        ? 'bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)]'
                        : 'bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)]'
                  }`}
                >
                  {event.adOpportunity}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-[color:var(--color-text-secondary)]">
                  {formatDate(event.date)}
                </span>
                <span className="text-sm font-medium text-[color:var(--color-primary)] tabular-nums">
                  {isPast ? 'Passed' : `${days}d`}
                </span>
              </div>

              {/* Relevance bar */}
              <div className="mt-2">
                <div className="flex items-center justify-between text-xs text-[color:var(--color-text-muted)] mb-1">
                  <span>Relevance</span>
                  <span className="tabular-nums">{event.relevanceScore}%</span>
                </div>
                <div className="w-full bg-[color:var(--color-border)] rounded-full h-1.5">
                  <div
                    className="h-1.5 rounded-full bg-[color:var(--color-primary)] transition-all duration-300"
                    style={{ width: `${event.relevanceScore}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FormatPreferenceChart({ preferences }: { preferences: FormatPreference[] }) {
  const segments = ['18-24', '25-34', '35-44', '45-54', '55+'];

  // Get max score for scaling
  const maxScore = Math.max(...preferences.map((p) => p.score));

  // Group by segment
  const segmentData = segments.map((segment) => ({
    segment,
    formats: FORMATS.map((format) => {
      const pref = preferences.find(
        (p) => p.segment === segment && p.format === format
      );
      return {
        format,
        score: pref?.score ?? 0,
      };
    }),
  }));

  const formatColors: Record<string, string> = {
    video_short: 'bg-[color:var(--color-primary)]',
    video_long: 'bg-[color:var(--color-secondary)]',
    static: 'bg-[color:var(--color-success)]',
    carousel: 'bg-[color:var(--color-warning)]',
    interactive: 'bg-[color:var(--color-error)]',
  };

  return (
    <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
      <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-2">
        Format Preferences by Age Segment
      </h2>
      <p className="text-[color:var(--color-text-muted)] text-sm mb-6">
        Audience preference scores for each ad format
      </p>

      <div className="space-y-6">
        {segmentData.map(({ segment, formats }) => (
          <div key={segment}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-[color:var(--color-text-primary)]">
                {segment}
              </span>
            </div>
            <div className="flex items-end gap-1 h-16">
              {formats.map(({ format, score }) => (
                <div
                  key={format}
                  className="flex-1 flex flex-col items-center"
                  title={`${formatFormatName(format)}: ${score}`}
                >
                  <div
                    className={`w-full ${formatColors[format]} rounded-t transition-all duration-300 hover:opacity-80`}
                    style={{ height: `${(score / maxScore) * 100}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 mt-6 pt-4 border-t border-[color:var(--color-border-subtle)]">
        {FORMATS.map((format) => (
          <div key={format} className="flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded ${formatColors[format]}`} />
            <span className="text-xs text-[color:var(--color-text-secondary)]">
              {formatFormatName(format)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// Main Page Component
// ============================================================================

export default function AdReceptionPage() {
  const {
    fatigueEntries,
    culturalEvents,
    formatPreferences,
    isLoading,
    isRefreshing,
    isUsingMockData,
    selectedCategory,
    setCategory,
  } = useAdReceptionData();

  const categories = ['beauty', 'electronics', 'fashion', 'fmcg', 'automotive'];

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-9 w-64 bg-[color:var(--color-surface-2)] rounded-lg" />
            <div className="h-5 w-48 bg-[color:var(--color-surface-2)] rounded mt-2" />
          </div>
          <div className="h-10 w-40 bg-[color:var(--color-surface-2)] rounded-lg" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-96 bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl" />
          <div className="h-96 bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl" />
        </div>
        <div className="h-72 bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-semibold text-gradient">
            Ad Reception
          </h1>
          <p className="text-[color:var(--color-text-secondary)] mt-2 flex items-center gap-2">
            Fatigue detection and cultural intelligence
            {isUsingMockData && (
              <span className="px-2 py-0.5 text-xs bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)] rounded">
                Demo Mode
              </span>
            )}
            {isRefreshing && (
              <svg
                className="w-4 h-4 animate-spin text-[color:var(--color-primary)]"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
            )}
          </p>
        </div>

        {/* Category selector */}
        <select
          value={selectedCategory}
          onChange={(e) => setCategory(e.target.value)}
          className="px-4 py-2 bg-[color:var(--color-surface-2)] border border-[color:var(--color-border)] rounded-lg text-[color:var(--color-text-primary)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[color:var(--color-primary)]/50"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat.charAt(0).toUpperCase() + cat.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Fatigue Heatmap - 2 columns */}
        <div className="lg:col-span-2">
          <FatigueHeatmap entries={fatigueEntries} />
        </div>

        {/* Cultural Calendar Sidebar - 1 column */}
        <div>
          <CulturalCalendarSidebar events={culturalEvents} />
        </div>
      </div>

      {/* Format Preferences Chart */}
      <FormatPreferenceChart preferences={formatPreferences} />

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-4">
          <p className="text-[color:var(--color-text-muted)] text-sm">Critical Fatigue</p>
          <p className="text-2xl font-display font-bold text-[color:var(--color-error)] tabular-nums">
            {fatigueEntries.filter((e) => e.severity === 'critical').length}
          </p>
          <p className="text-xs text-[color:var(--color-text-muted)] mt-1">
            format/platform combos
          </p>
        </div>
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-4">
          <p className="text-[color:var(--color-text-muted)] text-sm">Avg Fatigue Score</p>
          <p className="text-2xl font-display font-bold text-[color:var(--color-text-primary)] tabular-nums">
            {fatigueEntries.length > 0
              ? Math.round(
                  fatigueEntries.reduce((sum, e) => sum + e.fatigueScore, 0) /
                    fatigueEntries.length
                )
              : 0}
          </p>
          <p className="text-xs text-[color:var(--color-text-muted)] mt-1">across all combos</p>
        </div>
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-4">
          <p className="text-[color:var(--color-text-muted)] text-sm">Trending Up</p>
          <p className="text-2xl font-display font-bold text-[color:var(--color-warning)] tabular-nums">
            {fatigueEntries.filter((e) => e.trending === 'increasing').length}
          </p>
          <p className="text-xs text-[color:var(--color-text-muted)] mt-1">need attention</p>
        </div>
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-4">
          <p className="text-[color:var(--color-text-muted)] text-sm">Upcoming Events</p>
          <p className="text-2xl font-display font-bold text-[color:var(--color-primary)] tabular-nums">
            {culturalEvents.filter((e) => daysUntil(e.date) > 0).length}
          </p>
          <p className="text-xs text-[color:var(--color-text-muted)] mt-1">in next 60 days</p>
        </div>
      </div>
    </div>
  );
}
