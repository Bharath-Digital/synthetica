'use client';

import { useState, memo } from 'react';
import { INDIAN_STATES, NCCS_CLASSES, NCCS_DESCRIPTIONS } from '@synthetica/shared';
import type { NCCSClass } from '@synthetica/shared';

// NCCS color palette using CSS custom properties pattern
// These colors are data visualization specific and intentionally hardcoded for chart consistency
const NCCS_COLORS: Record<NCCSClass, string> = {
  A1: 'var(--chart-purple-600, #8B5CF6)',
  A2: 'var(--chart-purple-400, #A78BFA)',
  A3: 'var(--chart-purple-300, #C4B5FD)',
  B1: 'var(--chart-blue-500, #3B82F6)',
  B2: 'var(--chart-blue-400, #60A5FA)',
  C1: 'var(--chart-emerald-500, #10B981)',
  C2: 'var(--chart-emerald-400, #34D399)',
  D: 'var(--chart-amber-500, #F59E0B)',
  E1: 'var(--chart-orange-500, #F97316)',
  E2: 'var(--chart-red-500, #EF4444)',
};

type TabKey = 'overview' | 'spending' | 'digitalAccess' | 'consumerSentiment' | 'personas';

/** Mock HCES spending data by NCCS class */
const MOCK_HCES_SPENDING: Record<NCCSClass, { avgMonthly: number; pct: number }> = {
  A1: { avgMonthly: 125000, pct: 1 },
  A2: { avgMonthly: 75000, pct: 4 },
  A3: { avgMonthly: 45000, pct: 6 },
  B1: { avgMonthly: 28000, pct: 10 },
  B2: { avgMonthly: 18000, pct: 15 },
  C1: { avgMonthly: 12000, pct: 12 },
  C2: { avgMonthly: 8500, pct: 14 },
  D: { avgMonthly: 5500, pct: 13 },
  E1: { avgMonthly: 6500, pct: 12 },
  E2: { avgMonthly: 3500, pct: 13 },
};

/** Mock TRAI digital access data */
const MOCK_TRAI_DATA = {
  totalInternetSubscribers: 954.4,
  wirelessPct: 96.8,
  urbanPenetration: 112.5,
  ruralPenetration: 58.3,
  fiveGCoverage: 42.7,
  avgDataGb: 18.4,
  smartphonePenetration: 78.2,
  quarterlySummary: [
    { quarter: 'Q3 2024', subscribers: 912.3, growth: 2.1 },
    { quarter: 'Q4 2024', subscribers: 932.8, growth: 2.2 },
    { quarter: 'Q1 2025', subscribers: 954.4, growth: 2.3 },
  ],
};

/** Mock RBI Consumer Confidence data */
const MOCK_RBI_DATA = {
  currentPerceptionIndex: 95.7,
  futureExpectationIndex: 124.3,
  spendingIntentPct: 67.8,
  savingsIntentPct: 72.4,
  economicSituationPct: 58.2,
  employmentPct: 61.5,
  incomePct: 63.4,
  priceLevelPct: 42.1,
  surveyRound: 'March 2025',
  trend: [
    { round: 'Sep 2024', cpi: 89.2, fei: 118.5 },
    { round: 'Nov 2024', cpi: 91.8, fei: 120.1 },
    { round: 'Jan 2025', cpi: 93.5, fei: 122.4 },
    { round: 'Mar 2025', cpi: 95.7, fei: 124.3 },
  ],
};

/** Mock persona distribution data */
const MOCK_PERSONA_DISTRIBUTION = {
  byGender: { Male: 52, Female: 48 },
  byAgeGroup: {
    '18-24': 18,
    '25-34': 28,
    '35-44': 24,
    '45-54': 16,
    '55+': 14,
  },
  byCityTier: {
    Metro: 35,
    'Tier 2': 28,
    'Tier 3': 22,
    Rural: 15,
  },
  byDigitalAccess: {
    High: 32,
    Medium: 41,
    Low: 27,
  },
  totalPersonas: 2847,
  categories: 23,
  geos: 29,
};

function formatCurrency(amount: number): string {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1)}L`;
  }
  if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(1)}K`;
  }
  return `₹${amount}`;
}

function formatStateLabel(state: string): string {
  return state
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function HorizontalBar({ value, maxValue, color }: { value: number; maxValue: number; color: string }) {
  const percentage = (value / maxValue) * 100;
  return (
    <div className="w-full h-3 rounded-full" style={{ backgroundColor: 'var(--color-border)' }}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{
          width: `${percentage}%`,
          backgroundColor: color,
        }}
      />
    </div>
  );
}

function StatCard({
  label,
  value,
  subtitle,
  trend,
  color,
}: {
  label: string;
  value: string;
  subtitle?: string;
  trend?: { value: number; label: string };
  color?: string;
}) {
  return (
    <div className="card">
      <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
        {label}
      </p>
      <p className="text-2xl font-bold mt-1" style={{ color: color ?? 'var(--color-text-primary)' }}>
        {value}
      </p>
      {subtitle && (
        <p className="text-xs mt-1" style={{ color: 'var(--color-text-secondary)' }}>
          {subtitle}
        </p>
      )}
      {trend && (
        <div className="flex items-center gap-1 mt-2">
          <span
            className="text-xs font-medium"
            style={{ color: trend.value >= 0 ? 'var(--color-success)' : 'var(--color-error)' }}
          >
            {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)}%
          </span>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {trend.label}
          </span>
        </div>
      )}
    </div>
  );
}

function SpendingChart() {
  const maxSpending = Math.max(...Object.values(MOCK_HCES_SPENDING).map((d) => d.avgMonthly));
  const nccsColors: Record<NCCSClass, string> = {
    A1: '#8B5CF6',
    A2: '#A78BFA',
    A3: '#C4B5FD',
    B1: '#3B82F6',
    B2: '#60A5FA',
    C1: '#10B981',
    C2: '#34D399',
    D: '#F59E0B',
    E1: '#F97316',
    E2: '#EF4444',
  };

  return (
    <div className="space-y-3">
      {NCCS_CLASSES.map((nccs) => {
        const data = MOCK_HCES_SPENDING[nccs];
        return (
          <div key={nccs} className="grid grid-cols-12 gap-3 items-center">
            <div className="col-span-2">
              <span className="font-medium">{nccs}</span>
              <span className="text-xs ml-2" style={{ color: 'var(--color-text-muted)' }}>
                ({data.pct}%)
              </span>
            </div>
            <div className="col-span-7">
              <HorizontalBar value={data.avgMonthly} maxValue={maxSpending} color={nccsColors[nccs]} />
            </div>
            <div className="col-span-3 text-right">
              <span className="font-medium">{formatCurrency(data.avgMonthly)}</span>
              <span className="text-xs ml-1" style={{ color: 'var(--color-text-muted)' }}>
                /mo
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DigitalAccessCards() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-12 h-12 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, var(--color-primary), var(--color-secondary))' }}
          >
            <span className="text-xl">📱</span>
          </div>
          <div>
            <p className="font-bold text-xl">{MOCK_TRAI_DATA.totalInternetSubscribers}M</p>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Internet Subscribers
            </p>
          </div>
        </div>
        <div className="flex justify-between text-sm">
          <span style={{ color: 'var(--color-text-secondary)' }}>Urban</span>
          <span className="font-medium">{MOCK_TRAI_DATA.urbanPenetration}%</span>
        </div>
        <div className="flex justify-between text-sm mt-1">
          <span style={{ color: 'var(--color-text-secondary)' }}>Rural</span>
          <span className="font-medium">{MOCK_TRAI_DATA.ruralPenetration}%</span>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-12 h-12 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #10B981, #34D399)' }}
          >
            <span className="text-xl">📡</span>
          </div>
          <div>
            <p className="font-bold text-xl">{MOCK_TRAI_DATA.fiveGCoverage}%</p>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              5G Coverage
            </p>
          </div>
        </div>
        <div className="flex justify-between text-sm">
          <span style={{ color: 'var(--color-text-secondary)' }}>Wireless %</span>
          <span className="font-medium">{MOCK_TRAI_DATA.wirelessPct}%</span>
        </div>
        <div className="flex justify-between text-sm mt-1">
          <span style={{ color: 'var(--color-text-secondary)' }}>Avg Data/User</span>
          <span className="font-medium">{MOCK_TRAI_DATA.avgDataGb} GB</span>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-12 h-12 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #F59E0B, #FBBF24)' }}
          >
            <span className="text-xl">📈</span>
          </div>
          <div>
            <p className="font-bold text-xl">{MOCK_TRAI_DATA.smartphonePenetration}%</p>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Smartphone Penetration
            </p>
          </div>
        </div>
        <div className="space-y-2">
          {MOCK_TRAI_DATA.quarterlySummary.slice(-2).map((q) => (
            <div key={q.quarter} className="flex justify-between text-sm">
              <span style={{ color: 'var(--color-text-secondary)' }}>{q.quarter}</span>
              <span style={{ color: 'var(--color-success)' }}>+{q.growth}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ConsumerConfidenceDisplay() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card">
          <h4 className="font-medium mb-4">Current Perception Index (CPI)</h4>
          <div className="flex items-end gap-4">
            <p className="text-4xl font-bold" style={{ color: 'var(--color-primary)' }}>
              {MOCK_RBI_DATA.currentPerceptionIndex}
            </p>
            <div className="text-sm mb-1">
              <span style={{ color: 'var(--color-success)' }}>↑ 2.2</span>
              <span className="ml-1" style={{ color: 'var(--color-text-muted)' }}>
                from last survey
              </span>
            </div>
          </div>
          <p className="text-sm mt-2" style={{ color: 'var(--color-text-secondary)' }}>
            Measures current economic perception relative to a year ago
          </p>
        </div>

        <div className="card">
          <h4 className="font-medium mb-4">Future Expectation Index (FEI)</h4>
          <div className="flex items-end gap-4">
            <p className="text-4xl font-bold" style={{ color: 'var(--color-success)' }}>
              {MOCK_RBI_DATA.futureExpectationIndex}
            </p>
            <div className="text-sm mb-1">
              <span style={{ color: 'var(--color-success)' }}>↑ 1.9</span>
              <span className="ml-1" style={{ color: 'var(--color-text-muted)' }}>
                from last survey
              </span>
            </div>
          </div>
          <p className="text-sm mt-2" style={{ color: 'var(--color-text-secondary)' }}>
            Measures expectations for the year ahead
          </p>
        </div>
      </div>

      <div className="card">
        <h4 className="font-medium mb-4">Sentiment Breakdown</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Spending Intent
            </p>
            <p className="text-xl font-bold">{MOCK_RBI_DATA.spendingIntentPct}%</p>
          </div>
          <div>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Savings Intent
            </p>
            <p className="text-xl font-bold">{MOCK_RBI_DATA.savingsIntentPct}%</p>
          </div>
          <div>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Employment Outlook
            </p>
            <p className="text-xl font-bold">{MOCK_RBI_DATA.employmentPct}%</p>
          </div>
          <div>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Income Expectation
            </p>
            <p className="text-xl font-bold">{MOCK_RBI_DATA.incomePct}%</p>
          </div>
        </div>
      </div>

      <div className="card">
        <h4 className="font-medium mb-4">Trend (Last 4 Surveys)</h4>
        <div className="space-y-3">
          {MOCK_RBI_DATA.trend.map((t) => (
            <div key={t.round} className="grid grid-cols-3 gap-4 items-center">
              <span style={{ color: 'var(--color-text-secondary)' }}>{t.round}</span>
              <div className="flex items-center gap-2">
                <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                  CPI:
                </span>
                <span className="font-medium">{t.cpi}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                  FEI:
                </span>
                <span className="font-medium" style={{ color: 'var(--color-success)' }}>
                  {t.fei}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PersonaDistributionGrid() {
  const distributionSections = [
    { title: 'By Gender', data: MOCK_PERSONA_DISTRIBUTION.byGender, color: '#8B5CF6' },
    { title: 'By Age Group', data: MOCK_PERSONA_DISTRIBUTION.byAgeGroup, color: '#3B82F6' },
    { title: 'By City Tier', data: MOCK_PERSONA_DISTRIBUTION.byCityTier, color: '#10B981' },
    { title: 'By Digital Access', data: MOCK_PERSONA_DISTRIBUTION.byDigitalAccess, color: '#F59E0B' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Total Personas"
          value={MOCK_PERSONA_DISTRIBUTION.totalPersonas.toLocaleString()}
          subtitle="Generated across all categories"
        />
        <StatCard
          label="Categories Covered"
          value={String(MOCK_PERSONA_DISTRIBUTION.categories)}
          subtitle="Product categories with personas"
        />
        <StatCard
          label="Geographic Coverage"
          value={String(MOCK_PERSONA_DISTRIBUTION.geos)}
          subtitle="States and metros covered"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {distributionSections.map((section) => (
          <div key={section.title} className="card">
            <h4 className="font-medium mb-4">{section.title}</h4>
            <div className="space-y-3">
              {Object.entries(section.data).map(([label, value]) => (
                <div key={label}>
                  <div className="flex justify-between text-sm mb-1">
                    <span style={{ color: 'var(--color-text-secondary)' }}>{label}</span>
                    <span className="font-medium">{value}%</span>
                  </div>
                  <HorizontalBar value={value} maxValue={100} color={section.color} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h4 className="font-medium mb-4">NCCS Distribution</h4>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {NCCS_CLASSES.map((nccs) => (
            <div key={nccs} className="text-center p-3 rounded-lg" style={{ backgroundColor: 'var(--color-surface)' }}>
              <p className="text-xl font-bold">{nccs}</p>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                {NCCS_DESCRIPTIONS[nccs]}
              </p>
              <p className="text-sm mt-1 font-medium">{MOCK_HCES_SPENDING[nccs].pct}%</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function OverviewTab({ selectedState }: { selectedState: string }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          label="Internet Subscribers"
          value={`${MOCK_TRAI_DATA.totalInternetSubscribers}M`}
          subtitle="Total internet users"
          trend={{ value: 2.3, label: 'QoQ' }}
        />
        <StatCard
          label="Consumer Confidence"
          value={String(MOCK_RBI_DATA.currentPerceptionIndex)}
          subtitle="RBI CPI Index"
          trend={{ value: 2.2, label: 'vs last survey' }}
        />
        <StatCard
          label="Spending Intent"
          value={`${MOCK_RBI_DATA.spendingIntentPct}%`}
          subtitle="Planning to increase spending"
        />
        <StatCard
          label="5G Coverage"
          value={`${MOCK_TRAI_DATA.fiveGCoverage}%`}
          subtitle="Population with 5G access"
          trend={{ value: 8.5, label: 'YoY' }}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="font-bold text-lg mb-4">HCES Spending by NCCS Class</h3>
          <SpendingChart />
        </div>

        <div className="card">
          <h3 className="font-bold text-lg mb-4">State: {formatStateLabel(selectedState)}</h3>
          <div className="space-y-4">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                Urban/Rural Split
              </p>
              <div className="flex gap-2 mt-2">
                <div className="flex-1 rounded-lg p-3 text-center" style={{ backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-xl font-bold">65%</p>
                  <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    Urban
                  </p>
                </div>
                <div className="flex-1 rounded-lg p-3 text-center" style={{ backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-xl font-bold">35%</p>
                  <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    Rural
                  </p>
                </div>
              </div>
            </div>
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                Digital Adoption Index
              </p>
              <p className="text-2xl font-bold mt-1">72.4</p>
              <HorizontalBar value={72.4} maxValue={100} color="var(--color-primary)" />
            </div>
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                Consumer Spending Growth
              </p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-success)' }}>
                +8.2% YoY
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DemographicsPage() {
  const [selectedState, setSelectedState] = useState<string>(INDIAN_STATES[0]);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'overview', label: 'Overview' },
    { key: 'spending', label: 'Spending' },
    { key: 'digitalAccess', label: 'Digital Access' },
    { key: 'consumerSentiment', label: 'Consumer Sentiment' },
    { key: 'personas', label: 'Personas' },
  ];

  return (
    <div className="min-h-screen p-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Demographics Intelligence</h1>
          <p style={{ color: 'var(--color-text-secondary)' }} className="mt-1">
            HCES, TRAI, and RBI data for Indian consumer insights
          </p>
        </div>
        <select
          value={selectedState}
          onChange={(e) => setSelectedState(e.target.value)}
          className="px-4 py-2 rounded-lg font-medium cursor-pointer"
          style={{
            backgroundColor: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text-primary)',
          }}
        >
          {INDIAN_STATES.map((state) => (
            <option key={state} value={state}>
              {formatStateLabel(state)}
            </option>
          ))}
        </select>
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
        {activeTab === 'overview' && <OverviewTab selectedState={selectedState} />}

        {activeTab === 'spending' && (
          <div className="space-y-6">
            <div className="card">
              <h3 className="font-bold text-lg mb-4">Monthly Household Spending by NCCS Class</h3>
              <p className="text-sm mb-6" style={{ color: 'var(--color-text-secondary)' }}>
                Based on HCES (Household Consumer Expenditure Survey) data
              </p>
              <SpendingChart />
            </div>
            <div className="card">
              <h3 className="font-bold text-lg mb-4">NCCS Class Descriptions</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {NCCS_CLASSES.map((nccs) => (
                  <div
                    key={nccs}
                    className="flex items-center gap-3 p-3 rounded-lg"
                    style={{ backgroundColor: 'var(--color-surface)' }}
                  >
                    <span
                      className="w-10 h-10 rounded-lg flex items-center justify-center font-bold"
                      style={{ background: 'linear-gradient(135deg, var(--color-primary), var(--color-secondary))' }}
                    >
                      {nccs}
                    </span>
                    <div>
                      <p className="font-medium">{NCCS_DESCRIPTIONS[nccs]}</p>
                      <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                        Avg: {formatCurrency(MOCK_HCES_SPENDING[nccs].avgMonthly)}/month
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'digitalAccess' && (
          <div className="space-y-6">
            <DigitalAccessCards />
            <div className="card">
              <h3 className="font-bold text-lg mb-4">Digital Penetration by Region</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-4 rounded-lg" style={{ backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-2xl font-bold">{MOCK_TRAI_DATA.urbanPenetration}%</p>
                  <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                    Urban Internet
                  </p>
                </div>
                <div className="text-center p-4 rounded-lg" style={{ backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-2xl font-bold">{MOCK_TRAI_DATA.ruralPenetration}%</p>
                  <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                    Rural Internet
                  </p>
                </div>
                <div className="text-center p-4 rounded-lg" style={{ backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-2xl font-bold">{MOCK_TRAI_DATA.wirelessPct}%</p>
                  <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                    Wireless Access
                  </p>
                </div>
                <div className="text-center p-4 rounded-lg" style={{ backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-2xl font-bold">{MOCK_TRAI_DATA.avgDataGb} GB</p>
                  <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                    Avg Monthly Data
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'consumerSentiment' && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <span
                className="px-3 py-1 rounded-full text-sm font-medium"
                style={{
                  background: 'linear-gradient(135deg, var(--color-primary), var(--color-secondary))',
                }}
              >
                RBI Survey Round: {MOCK_RBI_DATA.surveyRound}
              </span>
            </div>
            <ConsumerConfidenceDisplay />
          </div>
        )}

        {activeTab === 'personas' && <PersonaDistributionGrid />}
      </div>
    </div>
  );
}
