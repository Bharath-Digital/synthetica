'use client';

import { useState } from 'react';
import { SUPPORTED_CATEGORIES } from '@synthetica/shared';
import type { CISEPackData, CISEInsight, LanguagePattern, CompetitorMention } from '@synthetica/shared';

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
    <div className="w-full h-2 rounded-full" style={{ backgroundColor: 'var(--color-border)' }}>
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{
          width: `${percentage}%`,
          background: 'linear-gradient(90deg, var(--color-primary), var(--color-secondary))',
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
    <div className="card">
      <div className="flex items-start justify-between gap-4 mb-3">
        <p className="font-medium flex-1">{insight.text}</p>
        {showSeverity && (
          <span
            className="px-2 py-1 rounded text-xs font-medium uppercase shrink-0"
            style={{
              backgroundColor: `color-mix(in srgb, ${getSeverityColor(severity)} 20%, transparent)`,
              color: getSeverityColor(severity),
            }}
          >
            {severity}
          </span>
        )}
      </div>
      <div className="mb-3">
        <FrequencyBar frequency={insight.frequency} maxFrequency={maxFrequency} />
      </div>
      <div className="flex items-center justify-between text-sm">
        <span style={{ color: 'var(--color-text-secondary)' }}>
          {insight.frequency} mentions
        </span>
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: getSentimentColor(insight.sentiment) }}
          />
          <span style={{ color: 'var(--color-text-muted)' }}>
            {getSentimentLabel(insight.sentiment)}
          </span>
        </div>
      </div>
      {insight.sources.length > 0 && (
        <p className="mt-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Sources: {insight.sources.slice(0, 3).join(', ')}
          {insight.sources.length > 3 && ` +${insight.sources.length - 3} more`}
        </p>
      )}
    </div>
  );
}

function LanguagePatternCard({ pattern }: { pattern: LanguagePattern }) {
  return (
    <div className="card">
      <div className="mb-3">
        <span
          className="inline-block px-3 py-1 rounded-full text-sm font-medium"
          style={{
            background: 'linear-gradient(135deg, var(--color-primary), var(--color-secondary))',
          }}
        >
          "{pattern.pattern}"
        </span>
      </div>
      <p className="text-sm mb-3" style={{ color: 'var(--color-text-secondary)' }}>
        {pattern.context}
      </p>
      <div className="space-y-2">
        {pattern.examples.slice(0, 2).map((example, idx) => (
          <p
            key={idx}
            className="text-sm italic pl-3"
            style={{
              borderLeft: '2px solid var(--color-accent)',
              color: 'var(--color-text-muted)',
            }}
          >
            "{example}"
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
          <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
            <th className="text-left py-3 px-4 font-medium" style={{ color: 'var(--color-text-secondary)' }}>
              Competitor
            </th>
            <th className="text-center py-3 px-4 font-medium" style={{ color: 'var(--color-text-secondary)' }}>
              Sentiment
            </th>
            <th className="text-center py-3 px-4 font-medium" style={{ color: 'var(--color-text-secondary)' }}>
              Mentions
            </th>
            <th className="text-left py-3 px-4 font-medium" style={{ color: 'var(--color-text-secondary)' }}>
              Strengths
            </th>
            <th className="text-left py-3 px-4 font-medium" style={{ color: 'var(--color-text-secondary)' }}>
              Weaknesses
            </th>
          </tr>
        </thead>
        <tbody>
          {competitors.map((competitor, idx) => (
            <tr
              key={idx}
              style={{ borderBottom: '1px solid var(--color-border)' }}
              className="hover:bg-card-hover transition-colors"
            >
              <td className="py-3 px-4 font-medium">{competitor.name}</td>
              <td className="py-3 px-4 text-center">
                <div className="flex items-center justify-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: getSentimentColor(competitor.sentiment) }}
                  />
                  <span>{(competitor.sentiment * 100).toFixed(0)}%</span>
                </div>
              </td>
              <td className="py-3 px-4 text-center">{competitor.mentions}</td>
              <td className="py-3 px-4">
                <div className="flex flex-wrap gap-1">
                  {competitor.strengths.slice(0, 2).map((s, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded text-xs"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--color-success) 20%, transparent)',
                        color: 'var(--color-success)',
                      }}
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </td>
              <td className="py-3 px-4">
                <div className="flex flex-wrap gap-1">
                  {competitor.weaknesses.slice(0, 2).map((w, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded text-xs"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--color-error) 20%, transparent)',
                        color: 'var(--color-error)',
                      }}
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
    <div className="card">
      <h4 className="font-medium mb-3">{format}</h4>
      <div className="space-y-3">
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span style={{ color: 'var(--color-text-secondary)' }}>Trust</span>
            <span style={{ color: 'var(--color-success)' }}>{(trust * 100).toFixed(0)}%</span>
          </div>
          <div className="w-full h-2 rounded-full" style={{ backgroundColor: 'var(--color-border)' }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${trust * 100}%`,
                backgroundColor: 'var(--color-success)',
              }}
            />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span style={{ color: 'var(--color-text-secondary)' }}>Fatigue</span>
            <span style={{ color: fatigue > 0.4 ? 'var(--color-warning)' : 'var(--color-text-muted)' }}>
              {(fatigue * 100).toFixed(0)}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full" style={{ backgroundColor: 'var(--color-border)' }}>
            <div
              className="h-full rounded-full"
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

  const maxPainPointFrequency = Math.max(...MOCK_PACK_DATA.painPoints.map(p => p.frequency));
  const maxObjectionFrequency = Math.max(...MOCK_PACK_DATA.objections.map(o => o.frequency));

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'painPoints', label: 'Pain Points' },
    { key: 'objections', label: 'Objections' },
    { key: 'languagePatterns', label: 'Language Patterns' },
    { key: 'competitors', label: 'Competitor Landscape' },
    { key: 'formats', label: 'Format Preferences' },
  ];

  return (
    <div className="min-h-screen p-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Category Intelligence</h1>
          <p style={{ color: 'var(--color-text-secondary)' }} className="mt-1">
            CISE (Category Intelligence Source Engine) insights and analytics
          </p>
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-4 py-2 rounded-lg font-medium cursor-pointer"
          style={{
            backgroundColor: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text-primary)',
          }}
        >
          {SUPPORTED_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {formatCategoryLabel(cat)}
            </option>
          ))}
        </select>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="card">
          <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Sources Scraped</p>
          <p className="text-2xl font-bold mt-1">{MOCK_STATUS.sourcesScraped.toLocaleString()}</p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-text-secondary)' }}>
            Across reviews, forums, social
          </p>
        </div>
        <div className="card">
          <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Extractions Completed</p>
          <p className="text-2xl font-bold mt-1">{MOCK_STATUS.extractionsCompleted.toLocaleString()}</p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-text-secondary)' }}>
            Pain points, desires, triggers
          </p>
        </div>
        <div className="card">
          <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Pack Freshness</p>
          <p className="text-2xl font-bold mt-1 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--color-success)' }} />
            {MOCK_STATUS.packFreshness}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-text-secondary)' }}>
            Last refreshed
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div
        className="flex gap-1 p-1 rounded-lg mb-6 overflow-x-auto"
        style={{ backgroundColor: 'var(--color-card)' }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className="px-4 py-2 rounded-md font-medium whitespace-nowrap transition-colors"
            style={{
              backgroundColor: activeTab === tab.key ? 'var(--color-primary)' : 'transparent',
              color: activeTab === tab.key ? 'white' : 'var(--color-text-secondary)',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'painPoints' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MOCK_PACK_DATA.painPoints.map((insight, idx) => (
              <InsightCard
                key={idx}
                insight={insight}
                maxFrequency={maxPainPointFrequency}
              />
            ))}
          </div>
        )}

        {activeTab === 'objections' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MOCK_PACK_DATA.objections.map((insight, idx) => (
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {MOCK_PACK_DATA.languagePatterns.map((pattern, idx) => (
              <LanguagePatternCard key={idx} pattern={pattern} />
            ))}
          </div>
        )}

        {activeTab === 'competitors' && (
          <div className="card p-0 overflow-hidden">
            <CompetitorTable competitors={MOCK_PACK_DATA.competitors} />
          </div>
        )}

        {activeTab === 'formats' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
      </div>
    </div>
  );
}
