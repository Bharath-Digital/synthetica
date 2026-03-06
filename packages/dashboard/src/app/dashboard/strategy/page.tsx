'use client';

import { useState, useEffect } from 'react';
import {
  TAFPMatrix,
  BriefCard,
  DecisionInsights,
  BehavioralPortfolio,
} from './components';
import type { TAFPCell, ThemeLift, Segment, PortfolioStats } from './components';
import { getStrategySessions } from '@/lib/api';
import {
  MOCK_SESSIONS,
  MOCK_TAFP_CELLS,
  MOCK_HIGH_LIFT_THEMES,
  MOCK_LOW_LIFT_THEMES,
  MOCK_PORTFOLIO_STATS,
  MOCK_SEGMENTS,
  RECOMMENDATIONS,
} from '@/lib/mocks/strategy';
import type { StrategySession } from '@synthetica/shared';

// ============================================================================
// DATA FETCHING HOOK
// ============================================================================

interface StrategyPageData {
  sessions: typeof MOCK_SESSIONS;
  tafpCells: TAFPCell[];
  highLiftThemes: ThemeLift[];
  lowLiftThemes: ThemeLift[];
  portfolioStats: PortfolioStats;
  segments: Segment[];
  isLoading: boolean;
  isUsingMockData: boolean;
}

function useStrategyData(): StrategyPageData {
  const [data, setData] = useState<StrategyPageData>({
    sessions: MOCK_SESSIONS,
    tafpCells: MOCK_TAFP_CELLS,
    highLiftThemes: MOCK_HIGH_LIFT_THEMES,
    lowLiftThemes: MOCK_LOW_LIFT_THEMES,
    portfolioStats: MOCK_PORTFOLIO_STATS,
    segments: MOCK_SEGMENTS,
    isLoading: true,
    isUsingMockData: true,
  });

  useEffect(() => {
    async function fetchData() {
      try {
        const response = await getStrategySessions();

        if (response.success && response.data && response.data.length > 0) {
          // Transform API response to match expected format
          // StrategySession doesn't have name/category/geo - derive from brandId and theme
          const sessions = response.data.map((session: StrategySession) => {
            // Map SessionStatus to UI status
            let uiStatus: 'active' | 'completed' | 'draft' = 'draft';
            if (session.status === 'completed') {
              uiStatus = 'completed';
            } else if (['generating', 'jury_scoring', 'building_pack'].includes(session.status)) {
              uiStatus = 'active';
            }

            return {
              id: session.id,
              name: session.theme || `Session ${session.id.slice(0, 8)}`,
              category: session.type || 'Strategy',
              geo: 'Pan-India', // Default geo since not in type
              status: uiStatus,
            };
          });

          setData({
            sessions,
            // For now, still use mock TAFP cells until matrix endpoint is implemented
            tafpCells: MOCK_TAFP_CELLS,
            highLiftThemes: MOCK_HIGH_LIFT_THEMES,
            lowLiftThemes: MOCK_LOW_LIFT_THEMES,
            portfolioStats: MOCK_PORTFOLIO_STATS,
            segments: MOCK_SEGMENTS,
            isLoading: false,
            isUsingMockData: false,
          });
        } else {
          // API call failed or returned empty - use mock data
          setData((prev) => ({ ...prev, isLoading: false, isUsingMockData: true }));
        }
      } catch {
        // Network error - fall back to mock data
        console.warn('Strategy API unavailable, using mock data');
        setData((prev) => ({ ...prev, isLoading: false, isUsingMockData: true }));
      }
    }

    fetchData();
  }, []);

  return data;
}

// ============================================================================
// COMPONENTS
// ============================================================================

function SessionSelector({
  sessions,
  selectedId,
  onSelect,
}: {
  sessions: typeof MOCK_SESSIONS;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const selected = sessions.find((s) => s.id === selectedId);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        className="input min-w-[240px] text-sm font-medium"
      >
        {sessions.map((session) => (
          <option key={session.id} value={session.id}>
            {session.name}
          </option>
        ))}
      </select>

      {selected && (
        <div className="flex items-center gap-2">
          <span className="badge badge-primary">
            {selected.category}
          </span>
          <span className="px-2 py-1 text-xs font-medium rounded-md bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
            {selected.geo}
          </span>
          <span
            className={`px-2 py-1 text-xs font-medium rounded-md ${
              selected.status === 'active'
                ? 'bg-[var(--color-success-subtle)] text-[var(--color-success)]'
                : selected.status === 'completed'
                ? 'bg-[var(--color-secondary)]/20 text-[var(--color-secondary)]'
                : 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)]'
            }`}
          >
            {selected.status}
          </span>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ produce, revise, kill }: { produce: number; revise: number; kill: number }) {
  return (
    <div className="flex items-center gap-4 px-4 py-2 rounded-lg bg-[var(--color-surface-1)] border border-[var(--color-border-subtle)]">
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-success)]" />
        <span className="text-sm font-semibold text-[var(--color-success)] tabular-nums">{produce}</span>
        <span className="text-xs text-[var(--color-text-muted)]">Produce</span>
      </div>
      <div className="w-px h-4 bg-[var(--color-border)]" />
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-warning)]" />
        <span className="text-sm font-semibold text-[var(--color-warning)] tabular-nums">{revise}</span>
        <span className="text-xs text-[var(--color-text-muted)]">Revise</span>
      </div>
      <div className="w-px h-4 bg-[var(--color-border)]" />
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-error)]" />
        <span className="text-sm font-semibold text-[var(--color-error)] tabular-nums">{kill}</span>
        <span className="text-xs text-[var(--color-text-muted)]">Kill</span>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function StrategyPage() {
  const {
    sessions,
    tafpCells,
    highLiftThemes,
    lowLiftThemes,
    portfolioStats,
    segments,
    isLoading,
    isUsingMockData,
  } = useStrategyData();

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedCell, setSelectedCell] = useState<TAFPCell | null>(null);

  // Set initial session when data loads
  useEffect(() => {
    if (sessions.length > 0 && !selectedSessionId) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  const produceCount = tafpCells.filter((c) => c.recommendation === RECOMMENDATIONS.PRODUCE).length;
  const reviseCount = tafpCells.filter((c) => c.recommendation === RECOMMENDATIONS.REVISE).length;
  const killCount = tafpCells.filter((c) => c.recommendation === RECOMMENDATIONS.KILL).length;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-background)] p-6 lg:p-8 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-2 border-[var(--color-primary)] border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-[var(--color-text-secondary)]">Loading strategy data...</p>
        </div>
      </div>
    );
  }

  const handleCellClick = (cell: TAFPCell) => {
    setSelectedCell(cell);
  };

  const handleCloseBrief = () => {
    setSelectedCell(null);
  };

  const handleSendToCreative = () => {
    // Mock action
    alert(`Sending "${selectedCell?.angle}" brief to creative team...`);
  };

  const handleDownloadPDF = () => {
    // Mock action
    alert(`Downloading PDF for "${selectedCell?.angle}"...`);
  };

  const handleRevise = () => {
    // Mock action
    alert(`Opening revision editor for "${selectedCell?.angle}"...`);
  };

  return (
    <div className="min-h-screen bg-[var(--color-background)] p-6 lg:p-8">
      {/* Page Header */}
      <header className="mb-8">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <h1 className="font-display text-3xl lg:text-4xl font-medium tracking-tight text-[var(--color-text-primary)]">
              Strategy Dashboard
            </h1>
            <p className="mt-2 text-[var(--color-text-secondary)] flex items-center gap-2">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
              TAFP Matrix — Theme × Angle × Format × Persona
              {isUsingMockData && (
                <span className="ml-2 px-2 py-0.5 text-xs bg-[var(--color-warning-subtle)] text-[var(--color-warning)] rounded">
                  Demo Mode
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <SessionSelector
              sessions={sessions}
              selectedId={selectedSessionId}
              onSelect={setSelectedSessionId}
            />
            <StatusBadge produce={produceCount} revise={reviseCount} kill={killCount} />
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 lg:gap-8">
        {/* Left Column - TAFP Matrix */}
        <section className="xl:col-span-7">
          <div className="surface p-5 lg:p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[var(--color-primary-subtle)] flex items-center justify-center">
                  <svg className="w-5 h-5 text-[var(--color-primary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                  </svg>
                </div>
                <div>
                  <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
                    TAFP Matrix
                  </h2>
                  <p className="text-sm text-[var(--color-text-muted)]">
                    Click any cell to view creative brief
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 text-xs font-medium rounded-full bg-[var(--color-surface-2)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]">
                {tafpCells.length} combinations
              </span>
            </div>

            <TAFPMatrix
              cells={tafpCells}
              onCellClick={handleCellClick}
              selectedCellId={selectedCell?.id ?? null}
            />
          </div>
        </section>

        {/* Right Column - Insights & Portfolio */}
        <aside className="xl:col-span-5 space-y-6">
          {/* Brief Card (when cell selected) */}
          {selectedCell && (
            <BriefCard
              cell={selectedCell}
              onClose={handleCloseBrief}
              onSendToCreative={handleSendToCreative}
              onDownloadPDF={handleDownloadPDF}
              onRevise={handleRevise}
            />
          )}

          {/* Decision Insights */}
          <DecisionInsights
            baseline={4.2}
            highLiftThemes={highLiftThemes}
            lowLiftThemes={lowLiftThemes}
          />

          {/* Behavioral Portfolio */}
          <BehavioralPortfolio
            stats={portfolioStats}
            segments={segments}
          />
        </aside>
      </div>
    </div>
  );
}
