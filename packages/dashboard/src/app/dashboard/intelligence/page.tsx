'use client';

import { useState, useEffect, useCallback } from 'react';
import { SUPPORTED_CATEGORIES } from '@synthetica/shared';
import type { CISEPack, CISEPackData, CISEInsight, LanguagePattern, CompetitorMention } from '@synthetica/shared';
import { getCISEPacks, getCISEReport } from '@/lib/api';

type TabKey = 'painPoints' | 'objections' | 'languagePatterns' | 'competitors' | 'formats';

const MOCK_PACK_DATA: CISEPackData = {
  painPoints: [
    { text: 'Battery drains too quickly during heavy usage', frequency: 847, sentiment: -0.72, sources: ['src_1', 'src_2', 'src_3'] },
    { text: 'Customer service takes forever to respond', frequency: 623, sentiment: -0.85, sources: ['src_4', 'src_5'] },
    { text: 'Price is too high compared to competitors', frequency: 589, sentiment: -0.65, sources: ['src_6', 'src_7', 'src_8'] },
    { text: 'App crashes frequently after updates', frequency: 456, sentiment: -0.91, sources: ['src_9'] },
    { text: 'Confusing return policy and process', frequency: 412, sentiment: -0.58, sources: ['src_10', 'src_11'] },
    { text: 'Product quality has decreased over time', frequency: 387, sentiment: -0.77, sources: ['src_12'] },
    { text: 'Shipping takes too long', frequency: 345, sentiment: -0.62, sources: ['src_13', 'src_14'] },
    { text: 'Instructions are unclear and incomplete', frequency: 298, sentiment: -0.54, sources: ['src_15'] },
  ],
  desires: [
    { text: 'Longer battery life that lasts all day', frequency: 912, sentiment: 0.88, sources: ['src_16', 'src_17'] },
    { text: 'More affordable pricing options', frequency: 756, sentiment: 0.72, sources: ['src_18'] },
    { text: 'Faster delivery within 24 hours', frequency: 634, sentiment: 0.81, sources: ['src_19', 'src_20'] },
    { text: 'Better customer support availability', frequency: 521, sentiment: 0.76, sources: ['src_21'] },
    { text: 'More color and style options', frequency: 445, sentiment: 0.69, sources: ['src_22'] },
  ],
  objections: [
    { text: 'Too expensive for what you get', frequency: 734, sentiment: -0.78, sources: ['src_23', 'src_24', 'src_25'] },
    { text: 'Not sure if it will work with my existing setup', frequency: 512, sentiment: -0.45, sources: ['src_26'] },
    { text: 'Worried about durability and longevity', frequency: 489, sentiment: -0.62, sources: ['src_27', 'src_28'] },
    { text: 'Heard mixed reviews from friends', frequency: 423, sentiment: -0.38, sources: ['src_29'] },
    { text: 'Brand is not well known', frequency: 356, sentiment: -0.42, sources: ['src_30'] },
    { text: 'Return process seems complicated', frequency: 312, sentiment: -0.55, sources: ['src_31'] },
    { text: 'No local service centers available', frequency: 287, sentiment: -0.67, sources: ['src_32'] },
  ],
  triggers: [
    { text: 'Limited time discount or sale', frequency: 1245, sentiment: 0.92, sources: ['src_33', 'src_34'] },
    { text: 'Recommendation from trusted friend or family', frequency: 987, sentiment: 0.89, sources: ['src_35'] },
    { text: 'Positive reviews with real photos', frequency: 856, sentiment: 0.85, sources: ['src_36', 'src_37'] },
    { text: 'Free shipping offer', frequency: 723, sentiment: 0.78, sources: ['src_38'] },
    { text: 'Product featured by influencer', frequency: 645, sentiment: 0.71, sources: ['src_39'] },
  ],
  languagePatterns: [
    { pattern: 'game changer', examples: ['This product is a total game changer for my morning routine', 'Absolute game changer for small spaces'], context: 'Expressing transformative positive impact' },
    { pattern: 'worth every rupee', examples: ['Honestly worth every rupee I spent', 'Finally a product worth every rupee'], context: 'Justifying purchase decision' },
    { pattern: 'wish I had bought sooner', examples: ['Only regret is I wish I had bought this sooner', 'Seriously wish I had bought it sooner'], context: 'Expressing delayed purchase regret' },
    { pattern: 'exceeded my expectations', examples: ['This totally exceeded my expectations', 'Quality exceeded my expectations'], context: 'Surprise at positive outcome' },
    { pattern: 'waste of money', examples: ['Complete waste of money', 'Turned out to be a waste of money'], context: 'Expressing strong dissatisfaction' },
    { pattern: 'not as advertised', examples: ['Product is not as advertised', 'Color was not as advertised'], context: 'Expectation mismatch complaint' },
    { pattern: 'bang for your buck', examples: ['Best bang for your buck in this range', 'Great bang for your buck'], context: 'Value proposition endorsement' },
    { pattern: 'my go-to brand now', examples: ['This has become my go-to brand now', 'Definitely my go-to brand now for skincare'], context: 'Brand loyalty declaration' },
  ],
  competitors: [
    { name: 'BrandX', sentiment: 0.65, mentions: 456, strengths: ['Affordable pricing', 'Wide availability', 'Good customer service'], weaknesses: ['Lower quality materials', 'Limited features'] },
    { name: 'ProTech', sentiment: 0.72, mentions: 389, strengths: ['Premium build quality', 'Innovative features'], weaknesses: ['High price point', 'Poor after-sales support'] },
    { name: 'ValueMart', sentiment: 0.45, mentions: 312, strengths: ['Budget friendly', 'Fast delivery'], weaknesses: ['Inconsistent quality', 'Limited warranty'] },
    { name: 'EliteCorp', sentiment: 0.81, mentions: 278, strengths: ['Excellent durability', 'Brand reputation'], weaknesses: ['Very expensive', 'Limited color options'] },
    { name: 'QuickBuy', sentiment: 0.38, mentions: 234, strengths: ['Fastest shipping', 'Easy returns'], weaknesses: ['Product quality issues', 'Generic designs'] },
  ],
};

const MOCK_STATUS = {
  sourcesScraped: 2847,
  extractionsCompleted: 12453,
  packFreshness: '2 days ago',
  lastUpdated: '2024-01-15T10:30:00Z',
};

const FORMAT_PREFERENCES = [
  { format: 'Video (15s)', trust: 0.82, fatigue: 0.35 },
  { format: 'Carousel', trust: 0.78, fatigue: 0.28 },
  { format: 'Static Image', trust: 0.71, fatigue: 0.45 },
  { format: 'Story', trust: 0.69, fatigue: 0.52 },
  { format: 'Reel', trust: 0.85, fatigue: 0.31 },
  { format: 'Collection', trust: 0.64, fatigue: 0.22 },
];

// ============================================================================
// DATA FETCHING HOOK
// ============================================================================

interface IntelligencePageData {
  packs: CISEPack[];
  selectedPack: CISEPack | null;
  packData: CISEPackData;
  status: {
    sourcesScraped: number;
    extractionsCompleted: number;
    packFreshness: string;
    lastUpdated: string;
  };
  report: {
    keyInsights: string[];
    recommendedAngles: Array<{ angle: string; description: string; confidence: number }>;
  } | null;
  isLoading: boolean;
  isPackLoading: boolean;
  isUsingMockData: boolean;
  error: string | null;
}

function useIntelligenceData(selectedCategory: string): IntelligencePageData & {
  fetchPackReport: (packId: string) => Promise<void>;
} {
  const [data, setData] = useState<IntelligencePageData>({
    packs: [],
    selectedPack: null,
    packData: MOCK_PACK_DATA,
    status: MOCK_STATUS,
    report: null,
    isLoading: true,
    isPackLoading: false,
    isUsingMockData: true,
    error: null,
  });

  // Fetch packs list on mount
  useEffect(() => {
    async function fetchPacks() {
      try {
        const response = await getCISEPacks();

        if (response.success && response.data && response.data.length > 0) {
          // Find pack matching selected category
          const matchingPack = response.data.find(
            (pack) => pack.category === selectedCategory
          ) || response.data[0];

          setData((prev) => ({
            ...prev,
            packs: response.data!,
            selectedPack: matchingPack,
            packData: matchingPack.packData,
            status: {
              sourcesScraped: matchingPack.sourcesCount,
              extractionsCompleted:
                matchingPack.packData.painPoints.length +
                matchingPack.packData.desires.length +
                matchingPack.packData.objections.length +
                matchingPack.packData.triggers.length,
              packFreshness: getRelativeTime(matchingPack.builtAt),
              lastUpdated: matchingPack.builtAt,
            },
            isLoading: false,
            isUsingMockData: false,
          }));
        } else {
          // API returned empty or failed - use mock data
          setData((prev) => ({
            ...prev,
            isLoading: false,
            isUsingMockData: true,
          }));
        }
      } catch {
        console.warn('CISE API unavailable, using mock data');
        setData((prev) => ({
          ...prev,
          isLoading: false,
          isUsingMockData: true,
          error: null, // Don't show error, just use mock data gracefully
        }));
      }
    }

    fetchPacks();
  }, [selectedCategory]);

  // Update selected pack when category changes
  useEffect(() => {
    if (data.packs.length > 0) {
      const matchingPack = data.packs.find(
        (pack) => pack.category === selectedCategory
      );

      if (matchingPack && matchingPack.id !== data.selectedPack?.id) {
        setData((prev) => ({
          ...prev,
          selectedPack: matchingPack,
          packData: matchingPack.packData,
          status: {
            sourcesScraped: matchingPack.sourcesCount,
            extractionsCompleted:
              matchingPack.packData.painPoints.length +
              matchingPack.packData.desires.length +
              matchingPack.packData.objections.length +
              matchingPack.packData.triggers.length,
            packFreshness: getRelativeTime(matchingPack.builtAt),
            lastUpdated: matchingPack.builtAt,
          },
          report: null, // Clear report when switching packs
        }));
      }
    }
  }, [selectedCategory, data.packs, data.selectedPack?.id]);

  const fetchPackReport = useCallback(async (packId: string) => {
    setData((prev) => ({ ...prev, isPackLoading: true }));

    try {
      const response = await getCISEReport(packId);

      if (response.success && response.data) {
        setData((prev) => ({
          ...prev,
          report: {
            keyInsights: response.data!.keyInsights,
            recommendedAngles: response.data!.recommendedAngles,
          },
          isPackLoading: false,
        }));
      } else {
        setData((prev) => ({ ...prev, isPackLoading: false }));
      }
    } catch {
      setData((prev) => ({ ...prev, isPackLoading: false }));
    }
  }, []);

  return { ...data, fetchPackReport };
}

function getRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffDays > 0) {
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  }
  if (diffHours > 0) {
    return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  }
  return 'Just now';
}

function getSentimentColor(sentiment: number): string {
  if (sentiment >= 0.5) return 'var(--color-success)';
  if (sentiment >= 0) return 'var(--color-warning)';
  return 'var(--color-error)';
}

function getSentimentLabel(sentiment: number): string {
  if (sentiment >= 0.5) return 'Positive';
  if (sentiment >= 0) return 'Neutral';
  return 'Negative';
}

function getSeverityFromSentiment(sentiment: number): 'high' | 'medium' | 'low' {
  if (sentiment <= -0.7) return 'high';
  if (sentiment <= -0.4) return 'medium';
  return 'low';
}

function getSeverityColor(severity: 'high' | 'medium' | 'low'): string {
  switch (severity) {
    case 'high': return 'var(--color-error)';
    case 'medium': return 'var(--color-warning)';
    case 'low': return 'var(--color-success)';
  }
}

function formatCategoryLabel(category: string): string {
  return category
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function FrequencyBar({ frequency, maxFrequency }: { frequency: number; maxFrequency: number }) {
  const percentage = (frequency / maxFrequency) * 100;
  return (
    <div className="w-full h-1.5 rounded-full bg-[var(--color-border)]">
      <div
        className="h-full rounded-full transition-all duration-500 ease-out"
        style={{
          width: `${percentage}%`,
          background: 'linear-gradient(90deg, var(--color-primary), var(--color-accent))',
        }}
      />
    </div>
  );
}

function InsightCard({ insight, maxFrequency, showSeverity = false }: {
  insight: CISEInsight;
  maxFrequency: number;
  showSeverity?: boolean;
}) {
  const severity = getSeverityFromSentiment(insight.sentiment);

  return (
    <div className="group surface p-5 hover:border-[var(--color-border-emphasis)] transition-all duration-200">
      <div className="flex items-start justify-between gap-4 mb-4">
        <p className="font-medium text-[var(--color-text-primary)] leading-relaxed flex-1">
          {insight.text}
        </p>
        {showSeverity && (
          <span
            className="px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide shrink-0"
            style={{
              backgroundColor: `color-mix(in srgb, ${getSeverityColor(severity)} 15%, transparent)`,
              color: getSeverityColor(severity),
            }}
          >
            {severity}
          </span>
        )}
      </div>

      <div className="mb-4">
        <FrequencyBar frequency={insight.frequency} maxFrequency={maxFrequency} />
      </div>

      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-[var(--color-text-secondary)] tabular-nums">
          {insight.frequency.toLocaleString()} mentions
        </span>
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: getSentimentColor(insight.sentiment) }}
          />
          <span className="text-sm text-[var(--color-text-muted)]">
            {getSentimentLabel(insight.sentiment)}
          </span>
        </div>
      </div>

      {insight.sources.length > 0 && (
        <p className="mt-3 pt-3 border-t border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)]">
          <span className="text-[var(--color-text-secondary)]">Sources:</span>{' '}
          {insight.sources.slice(0, 3).join(', ')}
          {insight.sources.length > 3 && (
            <span className="text-[var(--color-primary)]"> +{insight.sources.length - 3} more</span>
          )}
        </p>
      )}
    </div>
  );
}

function LanguagePatternCard({ pattern }: { pattern: LanguagePattern }) {
  return (
    <div className="group surface p-5 hover:border-[var(--color-border-emphasis)] transition-all duration-200">
      <div className="mb-4">
        <span className="inline-block px-4 py-1.5 rounded-full text-sm font-semibold text-[var(--color-text-inverted)] bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-accent)]">
          &ldquo;{pattern.pattern}&rdquo;
        </span>
      </div>

      <p className="text-sm text-[var(--color-text-secondary)] mb-4 leading-relaxed">
        {pattern.context}
      </p>

      <div className="space-y-2.5">
        {pattern.examples.slice(0, 2).map((example, idx) => (
          <p
            key={idx}
            className="text-sm italic pl-4 text-[var(--color-text-muted)] border-l-2 border-[var(--color-accent)]"
          >
            &ldquo;{example}&rdquo;
          </p>
        ))}
      </div>
    </div>
  );
}

function CompetitorTable({ competitors }: { competitors: CompetitorMention[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-[var(--color-border)]">
            <th className="text-left py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Competitor
            </th>
            <th className="text-center py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Sentiment
            </th>
            <th className="text-center py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Mentions
            </th>
            <th className="text-left py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Strengths
            </th>
            <th className="text-left py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Weaknesses
            </th>
          </tr>
        </thead>
        <tbody>
          {competitors.map((competitor, idx) => (
            <tr
              key={idx}
              className="border-b border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-hover)] transition-colors"
            >
              <td className="py-4 px-5">
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {competitor.name}
                </span>
              </td>
              <td className="py-4 px-5">
                <div className="flex items-center justify-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: getSentimentColor(competitor.sentiment) }}
                  />
                  <span className="font-medium tabular-nums text-[var(--color-text-secondary)]">
                    {(competitor.sentiment * 100).toFixed(0)}%
                  </span>
                </div>
              </td>
              <td className="py-4 px-5 text-center">
                <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                  {competitor.mentions.toLocaleString()}
                </span>
              </td>
              <td className="py-4 px-5">
                <div className="flex flex-wrap gap-1.5">
                  {competitor.strengths.slice(0, 2).map((s, i) => (
                    <span
                      key={i}
                      className="px-2 py-1 rounded-md text-xs font-medium bg-[var(--color-success-subtle)] text-[var(--color-success)]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </td>
              <td className="py-4 px-5">
                <div className="flex flex-wrap gap-1.5">
                  {competitor.weaknesses.slice(0, 2).map((w, i) => (
                    <span
                      key={i}
                      className="px-2 py-1 rounded-md text-xs font-medium bg-[var(--color-error-subtle)] text-[var(--color-error)]"
                    >
                      {w}
                    </span>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FormatPreferenceCard({ format, trust, fatigue }: {
  format: string;
  trust: number;
  fatigue: number;
}) {
  return (
    <div className="surface p-5 hover:border-[var(--color-border-emphasis)] transition-all duration-200">
      <h4 className="font-semibold text-[var(--color-text-primary)] mb-4">{format}</h4>

      <div className="space-y-4">
        {/* Trust Score */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-[var(--color-text-secondary)]">Trust Score</span>
            <span className="text-sm font-semibold text-[var(--color-success)] tabular-nums">
              {(trust * 100).toFixed(0)}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[var(--color-border)]">
            <div
              className="h-full rounded-full bg-[var(--color-success)] transition-all duration-500"
              style={{ width: `${trust * 100}%` }}
            />
          </div>
        </div>

        {/* Fatigue Level */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-[var(--color-text-secondary)]">Fatigue Level</span>
            <span
              className="text-sm font-semibold tabular-nums"
              style={{ color: fatigue > 0.4 ? 'var(--color-warning)' : 'var(--color-text-muted)' }}
            >
              {(fatigue * 100).toFixed(0)}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[var(--color-border)]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${fatigue * 100}%`,
                backgroundColor: fatigue > 0.4 ? 'var(--color-warning)' : 'var(--color-text-muted)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function IntelligencePage() {
  const [selectedCategory, setSelectedCategory] = useState<string>(SUPPORTED_CATEGORIES[0]);
  const [activeTab, setActiveTab] = useState<TabKey>('painPoints');

  const {
    packData,
    status,
    isLoading,
    isUsingMockData,
  } = useIntelligenceData(selectedCategory);

  const maxPainPointFrequency = Math.max(...packData.painPoints.map(p => p.frequency));
  const maxObjectionFrequency = Math.max(...packData.objections.map(o => o.frequency));

  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: 'painPoints', label: 'Pain Points', count: packData.painPoints.length },
    { key: 'objections', label: 'Objections', count: packData.objections.length },
    { key: 'languagePatterns', label: 'Language Patterns', count: packData.languagePatterns.length },
    { key: 'competitors', label: 'Competitor Landscape', count: packData.competitors.length },
    { key: 'formats', label: 'Format Preferences' },
  ];

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-background)] p-6 lg:p-8">
        {/* Page Header Skeleton */}
        <header className="mb-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="h-10 w-64 bg-[var(--color-surface-2)] rounded-lg animate-pulse" />
              <div className="mt-2 h-5 w-80 bg-[var(--color-surface-2)] rounded animate-pulse" />
            </div>
            <div className="h-10 w-[280px] bg-[var(--color-surface-2)] rounded-lg animate-pulse" />
          </div>
        </header>

        {/* Status Cards Skeleton */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6 mb-8">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="h-4 w-24 bg-[var(--color-surface-2)] rounded animate-pulse" />
                <div className="w-8 h-8 bg-[var(--color-surface-2)] rounded-lg animate-pulse" />
              </div>
              <div className="h-9 w-20 bg-[var(--color-surface-2)] rounded animate-pulse" />
              <div className="mt-2 h-4 w-32 bg-[var(--color-surface-2)] rounded animate-pulse" />
            </div>
          ))}
        </section>

        {/* Tab Skeleton */}
        <div className="mb-8 h-12 bg-[var(--color-surface-1)] rounded-xl animate-pulse" />

        {/* Content Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface p-5">
              <div className="h-5 w-3/4 bg-[var(--color-surface-2)] rounded animate-pulse mb-4" />
              <div className="h-2 w-full bg-[var(--color-surface-2)] rounded animate-pulse mb-4" />
              <div className="flex justify-between">
                <div className="h-4 w-20 bg-[var(--color-surface-2)] rounded animate-pulse" />
                <div className="h-4 w-16 bg-[var(--color-surface-2)] rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-background)] p-6 lg:p-8">
      {/* Page Header */}
      <header className="mb-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <h1 className="font-display text-3xl lg:text-4xl font-medium tracking-tight text-[var(--color-text-primary)]">
              Category Intelligence
            </h1>
            <p className="mt-2 text-[var(--color-text-secondary)] flex items-center gap-2">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
              CISE (Category Intelligence Source Engine) insights and analytics
              {isUsingMockData && (
                <span className="ml-2 px-2 py-0.5 text-xs bg-[var(--color-warning-subtle)] text-[var(--color-warning)] rounded">
                  Demo Mode
                </span>
              )}
            </p>
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="input max-w-[280px] text-sm font-medium"
          >
            {SUPPORTED_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {formatCategoryLabel(cat)}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Status Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6 mb-8">
        <div className="surface p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
              Sources Scraped
            </p>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-primary-subtle)] flex items-center justify-center">
              <svg className="w-4 h-4 text-[var(--color-primary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {status.sourcesScraped.toLocaleString()}
          </p>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Across reviews, forums, social
          </p>
        </div>

        <div className="surface p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
              Extractions
            </p>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-secondary)]/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-[var(--color-secondary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
              </svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {status.extractionsCompleted.toLocaleString()}
          </p>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Pain points, desires, triggers
          </p>
        </div>

        <div className="surface p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
              Pack Freshness
            </p>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-success-subtle)] flex items-center justify-center">
              <svg className="w-4 h-4 text-[var(--color-success)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-success)] animate-pulse" />
            <p className="text-3xl font-bold text-[var(--color-text-primary)]">
              {status.packFreshness}
            </p>
          </div>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Last refreshed
          </p>
        </div>
      </section>

      {/* Tab Navigation */}
      <nav className="mb-8">
        <div className="flex gap-1 p-1.5 rounded-xl bg-[var(--color-surface-1)] border border-[var(--color-border-subtle)] overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`
                relative px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all duration-200
                ${activeTab === tab.key
                  ? 'bg-[var(--color-primary)] text-[var(--color-text-inverted)] shadow-[var(--shadow-glow)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                }
              `}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className={`
                  ml-2 px-1.5 py-0.5 text-xs font-bold rounded-md
                  ${activeTab === tab.key
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)]'
                  }
                `}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* Tab Content */}
      <section>
        {activeTab === 'painPoints' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
            {packData.painPoints.map((insight, idx) => (
              <InsightCard
                key={idx}
                insight={insight}
                maxFrequency={maxPainPointFrequency}
              />
            ))}
          </div>
        )}

        {activeTab === 'objections' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
            {packData.objections.map((insight, idx) => (
              <InsightCard
                key={idx}
                insight={insight}
                maxFrequency={maxObjectionFrequency}
                showSeverity
              />
            ))}
          </div>
        )}

        {activeTab === 'languagePatterns' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-6">
            {packData.languagePatterns.map((pattern, idx) => (
              <LanguagePatternCard key={idx} pattern={pattern} />
            ))}
          </div>
        )}

        {activeTab === 'competitors' && (
          <div className="surface overflow-hidden">
            <CompetitorTable competitors={packData.competitors} />
          </div>
        )}

        {activeTab === 'formats' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-6">
            {FORMAT_PREFERENCES.map((pref, idx) => (
              <FormatPreferenceCard
                key={idx}
                format={pref.format}
                trust={pref.trust}
                fatigue={pref.fatigue}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
