'use client';

import { useEffect, useRef, useState } from 'react';
import {
  connectShadowAccount,
  getShadowCampaigns,
  importShadowCampaigns,
} from '@/lib/api';
import type {
  ShadowCampaignData,
  ShadowImportSummary,
} from '@/lib/api';

// ============================================================================
// TYPES
// ============================================================================

interface ShadowPrediction {
  id: string;
  campaignName: string;
  adSetName: string;
  predictedScore: number;
  actualScore: number;
  accuracy: number;
  status: 'accurate' | 'close' | 'off';
  date: string;
}

interface CalibrationEntry {
  personaName: string;
  previousWeight: number;
  newWeight: number;
  change: number;
  reason: string;
}

interface SelfCompetitionAlert {
  id: string;
  severity: 'high' | 'medium' | 'low';
  overlapType: string;
  existingCampaign: string;
  newCampaign: string;
  overlapPct: number;
  recommendation: string;
}

interface ShadowPageData {
  campaigns: ShadowCampaignData[];
  isLoading: boolean;
  isUsingMockData: boolean;
  refetch: () => Promise<void>;
}

interface ShadowConnectInput {
  brandId: string;
  adAccountId: string;
  accessToken: string;
}

// ============================================================================
// MOCK DATA - Indian Health Supplement Campaigns
// ============================================================================

const MOCK_SHADOW_PREDICTIONS: ShadowPrediction[] = [
  { id: 'sp-001', campaignName: 'Ashwagandha Immunity Q4', adSetName: 'Urban Professionals 25-40', predictedScore: 78, actualScore: 82, accuracy: 95, status: 'accurate', date: '2024-01-15' },
  { id: 'sp-002', campaignName: 'Ashwagandha Immunity Q4', adSetName: 'Fitness Enthusiasts Metro', predictedScore: 85, actualScore: 79, accuracy: 93, status: 'accurate', date: '2024-01-15' },
  { id: 'sp-003', campaignName: 'Protein Powder Gym Launch', adSetName: 'Gym Goers 18-30', predictedScore: 88, actualScore: 76, accuracy: 86, status: 'close', date: '2024-01-08' },
  { id: 'sp-004', campaignName: 'Sleep Better Ashwagandha', adSetName: 'IT Professionals', predictedScore: 81, actualScore: 84, accuracy: 96, status: 'accurate', date: '2024-01-02' },
];

const MOCK_SHADOW_CAMPAIGNS: ShadowCampaignData[] = [
  {
    id: 'camp-001',
    name: 'Ashwagandha Immunity Q4',
    status: 'active',
    spend: 186000,
    impressions: 2450000,
    clicks: 76320,
    conversions: 1824,
    ctr: 3.12,
    cpc: 2.44,
    roas: 4.8,
  },
  {
    id: 'camp-002',
    name: 'Chyawanprash Winter Push',
    status: 'paused',
    spend: 128500,
    impressions: 1380000,
    clicks: 42180,
    conversions: 1042,
    ctr: 3.06,
    cpc: 3.05,
    roas: 3.9,
  },
  {
    id: 'camp-003',
    name: 'Protein Powder Gym Launch',
    status: 'active',
    spend: 214000,
    impressions: 3120000,
    clicks: 91450,
    conversions: 1516,
    ctr: 2.93,
    cpc: 2.34,
    roas: 5.1,
  },
  {
    id: 'camp-004',
    name: 'Sleep Better Ashwagandha',
    status: 'completed',
    spend: 96500,
    impressions: 1010000,
    clicks: 33835,
    conversions: 708,
    ctr: 3.35,
    cpc: 2.85,
    roas: 4.4,
  },
];

const MOCK_CALIBRATION_ENTRIES: CalibrationEntry[] = [
  {
    personaName: 'Urban Health Seeker Priya',
    previousWeight: 0.72,
    newWeight: 0.78,
    change: 0.06,
    reason: 'Consistently accurate predictions for immunity campaigns',
  },
  {
    personaName: 'Fitness Enthusiast Arjun',
    previousWeight: 0.68,
    newWeight: 0.65,
    change: -0.03,
    reason: 'Overestimated protein powder appeal to casual gym-goers',
  },
  {
    personaName: 'Traditional Wellness Meera',
    previousWeight: 0.75,
    newWeight: 0.82,
    change: 0.07,
    reason: 'Strong accuracy for Ayurvedic product predictions',
  },
  {
    personaName: 'Senior Health Seeker',
    previousWeight: 0.65,
    newWeight: 0.52,
    change: -0.13,
    reason: 'Significant miss on multivitamin campaign targeting',
  },
];

const MOCK_SELF_COMPETITION_ALERTS: SelfCompetitionAlert[] = [
  {
    id: 'sca-001',
    severity: 'high',
    overlapType: 'Audience Overlap',
    existingCampaign: 'Ashwagandha Immunity Q4',
    newCampaign: 'Sleep Better Ashwagandha',
    overlapPct: 68,
    recommendation: 'Consider excluding existing converters or use frequency capping',
  },
  {
    id: 'sca-002',
    severity: 'medium',
    overlapType: 'Creative Fatigue Risk',
    existingCampaign: 'Protein Powder Gym Launch',
    newCampaign: 'Protein Powder Women Focus',
    overlapPct: 42,
    recommendation: 'Refresh creatives or stagger launch by 2 weeks',
  },
  {
    id: 'sca-003',
    severity: 'low',
    overlapType: 'Keyword Cannibalization',
    existingCampaign: 'Chyawanprash Winter Push',
    newCampaign: 'Immunity Booster Generic',
    overlapPct: 28,
    recommendation: 'Add negative keywords to prevent bid competition',
  },
];

// ============================================================================
// COMPONENTS
// ============================================================================

function CampaignImport() {
  const [isDragActive, setIsDragActive] = useState(false);

  return (
    <div className="surface p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-[var(--color-primary-subtle)] flex items-center justify-center">
          <svg className="w-5 h-5 text-[var(--color-primary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
        </div>
        <div>
          <h2 className="font-display font-bold">Campaign Import</h2>
          <p className="text-sm text-[var(--color-text-muted)]">Upload historical campaign data for shadow analysis</p>
        </div>
      </div>

      <div
        className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
          isDragActive ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]' : 'border-[var(--color-border)] hover:border-[var(--color-border-emphasis)]'
        }`}
        onDragEnter={() => setIsDragActive(true)}
        onDragLeave={() => setIsDragActive(false)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => setIsDragActive(false)}
      >
        <svg className="w-12 h-12 mx-auto text-[var(--color-text-muted)] mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <p className="text-[var(--color-text-secondary)] mb-2">Drop your CSV or paste campaign data</p>
        <p className="text-[var(--color-text-muted)] text-sm mb-4">Supports Meta Ads Manager export format</p>
        <button className="btn btn-secondary">
          Browse Files
        </button>
      </div>

      <div className="mt-4 flex items-center gap-4 text-xs text-[var(--color-text-muted)]">
        <span className="flex items-center gap-1">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          CSV, XLSX supported
        </span>
        <span className="flex items-center gap-1">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          Data stays private
        </span>
      </div>
    </div>
  );
}

const PREDICTIONS_PER_PAGE = 10;

function ShadowPredictionsTable({ predictions }: { predictions: ShadowPrediction[] }) {
  const [currentPage, setCurrentPage] = useState(1);

  const totalPages = Math.ceil(predictions.length / PREDICTIONS_PER_PAGE);
  const startIndex = (currentPage - 1) * PREDICTIONS_PER_PAGE;
  const paginatedPredictions = predictions.slice(startIndex, startIndex + PREDICTIONS_PER_PAGE);

  return (
    <div className="surface p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--color-secondary)]/20 flex items-center justify-center">
            <svg className="w-5 h-5 text-[var(--color-secondary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <div>
            <h2 className="font-display font-bold">Shadow Predictions</h2>
            <p className="text-sm text-[var(--color-text-muted)]">Predicted vs actual scores for historical ads</p>
          </div>
        </div>
        <span className="text-xs text-[var(--color-text-muted)]">{predictions.length} campaigns analyzed</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
              <th className="pb-3 font-medium">Campaign / Ad Set</th>
              <th className="pb-3 font-medium text-center">Predicted</th>
              <th className="pb-3 font-medium text-center">Actual</th>
              <th className="pb-3 font-medium text-center">Accuracy</th>
              <th className="pb-3 font-medium text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {paginatedPredictions.map((pred) => (
              <tr key={pred.id} className="border-b border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-hover)] transition-colors">
                <td className="py-3">
                  <div className="font-medium">{pred.campaignName}</div>
                  <div className="text-[var(--color-text-muted)] text-xs">{pred.adSetName}</div>
                </td>
                <td className="py-3 text-center">
                  <span className="px-2 py-1 bg-[var(--color-surface-2)] rounded text-xs font-mono tabular-nums">
                    {pred.predictedScore}
                  </span>
                </td>
                <td className="py-3 text-center">
                  <span className="px-2 py-1 bg-[var(--color-surface-2)] rounded text-xs font-mono tabular-nums">
                    {pred.actualScore}
                  </span>
                </td>
                <td className="py-3 text-center">
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      pred.accuracy >= 90
                        ? 'text-[var(--color-success)]'
                        : pred.accuracy >= 80
                        ? 'text-[var(--color-warning)]'
                        : 'text-[var(--color-error)]'
                    }`}
                  >
                    {pred.accuracy}%
                  </span>
                </td>
                <td className="py-3 text-center">
                  <span
                    className={`badge ${
                      pred.status === 'accurate'
                        ? 'badge-success'
                        : pred.status === 'close'
                        ? 'badge-warning'
                        : 'badge-error'
                    }`}
                  >
                    {pred.status === 'accurate' ? 'Accurate' : pred.status === 'close' ? 'Close' : 'Off'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-[var(--color-border)]">
          <span className="text-xs text-[var(--color-text-muted)]">
            Showing {startIndex + 1}-{Math.min(startIndex + PREDICTIONS_PER_PAGE, predictions.length)} of {predictions.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="btn btn-secondary text-xs py-1 px-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="text-xs text-[var(--color-text-secondary)]">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="btn btn-secondary text-xs py-1 px-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AccuracyReport() {
  const spearmanRho = 0.847;
  const mae = 5.2;
  const percentileAccuracy = 89;

  const gaugeAngle = (spearmanRho + 1) * 90;

  return (
    <div className="surface p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-lg bg-[var(--color-success-subtle)] flex items-center justify-center">
          <svg className="w-5 h-5 text-[var(--color-success)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div>
          <h2 className="font-display font-bold">Accuracy Report</h2>
          <p className="text-sm text-[var(--color-text-muted)]">Model calibration metrics</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Spearman ρ Gauge */}
        <div className="flex flex-col items-center">
          <div className="relative w-32 h-16 overflow-hidden mb-2">
            <div className="absolute inset-0 flex items-end justify-center">
              <div className="w-32 h-32 rounded-full border-8 border-[var(--color-surface-2)]" />
            </div>
            <div
              className="absolute inset-0 flex items-end justify-center"
              style={{
                clipPath: 'polygon(0 100%, 100% 100%, 100% 0, 50% 0, 50% 100%)',
              }}
            >
              <div
                className="w-32 h-32 rounded-full border-8 border-[var(--color-success)]"
                style={{
                  transform: `rotate(${gaugeAngle - 180}deg)`,
                  transformOrigin: 'center center',
                }}
              />
            </div>
            <div className="absolute inset-0 flex items-end justify-center pb-2">
              <span className="text-2xl font-bold tabular-nums">{spearmanRho.toFixed(3)}</span>
            </div>
          </div>
          <span className="text-sm text-[var(--color-text-secondary)]">Spearman ρ</span>
          <span className="text-xs text-[var(--color-success)]">Strong correlation</span>
        </div>

        {/* MAE */}
        <div className="flex flex-col items-center justify-center">
          <div className="text-3xl font-bold tabular-nums mb-1">{mae}</div>
          <span className="text-sm text-[var(--color-text-secondary)]">Mean Absolute Error</span>
          <span className="text-xs text-[var(--color-success)]">±{mae} points average</span>
        </div>

        {/* Percentile Accuracy */}
        <div className="flex flex-col items-center justify-center">
          <div className="text-3xl font-bold tabular-nums mb-1">{percentileAccuracy}%</div>
          <span className="text-sm text-[var(--color-text-secondary)]">Percentile Accuracy</span>
          <span className="text-xs text-[var(--color-success)]">Correct quartile placement</span>
        </div>
      </div>

      <div className="mt-6 pt-4 border-t border-[var(--color-border)]">
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--color-text-muted)]">Last calibration: 2 hours ago</span>
          <button className="text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] transition-colors">
            View full report →
          </button>
        </div>
      </div>
    </div>
  );
}

function CalibrationStatus({ entries }: { entries: CalibrationEntry[] }) {
  return (
    <div className="surface p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-[var(--color-warning-subtle)] flex items-center justify-center">
          <svg className="w-5 h-5 text-[var(--color-warning)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
        </div>
        <div>
          <h2 className="font-display font-bold">Calibration Status</h2>
          <p className="text-sm text-[var(--color-text-muted)]">Persona weight adjustments based on accuracy</p>
        </div>
      </div>

      <div className="space-y-3">
        {entries.map((entry, idx) => (
          <div key={idx} className="p-3 bg-[var(--color-surface-2)] rounded-lg transition-all duration-200 hover:scale-[1.01]">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium text-sm">{entry.personaName}</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--color-text-muted)] tabular-nums">{entry.previousWeight.toFixed(2)}</span>
                <svg className="w-3 h-3 text-[var(--color-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
                <span className="text-xs font-mono tabular-nums">{entry.newWeight.toFixed(2)}</span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    entry.change > 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]'
                  }`}
                >
                  {entry.change > 0 ? '+' : ''}{entry.change.toFixed(2)}
                </span>
              </div>
            </div>
            <p className="text-xs text-[var(--color-text-muted)]">{entry.reason}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SelfCompetitionAlerts({ alerts }: { alerts: SelfCompetitionAlert[] }) {
  return (
    <div className="surface p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-[var(--color-error-subtle)] flex items-center justify-center">
          <svg className="w-5 h-5 text-[var(--color-error)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <div>
          <h2 className="font-display font-bold">Self-Competition Alerts</h2>
          <p className="text-sm text-[var(--color-text-muted)]">Potential conflicts with existing campaigns</p>
        </div>
      </div>

      <div className="space-y-3">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className={`p-4 rounded-lg border transition-all duration-200 hover:scale-[1.01] ${
              alert.severity === 'high'
                ? 'bg-[var(--color-error-subtle)] border-[var(--color-error)]/30'
                : alert.severity === 'medium'
                ? 'bg-[var(--color-warning-subtle)] border-[var(--color-warning)]/30'
                : 'bg-[var(--color-secondary)]/10 border-[var(--color-secondary)]/30'
            }`}
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2">
                <span
                  className={`badge ${
                    alert.severity === 'high'
                      ? 'badge-error'
                      : alert.severity === 'medium'
                      ? 'badge-warning'
                      : 'badge-primary'
                  }`}
                >
                  {alert.severity.toUpperCase()}
                </span>
                <span className="text-sm text-[var(--color-text-secondary)]">{alert.overlapType}</span>
              </div>
              <span className="text-sm font-mono tabular-nums">{alert.overlapPct}% overlap</span>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-3 text-sm">
              <div>
                <span className="text-[var(--color-text-muted)] text-xs">Existing</span>
                <p className="truncate">{alert.existingCampaign}</p>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] text-xs">New</span>
                <p className="truncate">{alert.newCampaign}</p>
              </div>
            </div>

            <p className="text-xs text-[var(--color-text-secondary)] flex items-start gap-1">
              <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {alert.recommendation}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function ShadowPage() {
  return (
    <div className="min-h-screen p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-2xl font-medium tracking-tight text-gradient">
            Shadow Mode
          </h1>
          <p className="text-[var(--color-text-muted)] mt-1">
            Analyze historical campaigns and calibrate prediction accuracy
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn btn-secondary">
            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Sync Now
          </button>
          <button className="btn btn-primary">
            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
            Connect Meta Account
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column - Import + Predictions */}
        <div className="xl:col-span-8 space-y-6">
          <CampaignImport />
          <ShadowPredictionsTable predictions={MOCK_SHADOW_PREDICTIONS} />
        </div>

        {/* Right Column - Metrics + Alerts */}
        <div className="xl:col-span-4 space-y-6">
          <AccuracyReport />
          <CalibrationStatus entries={MOCK_CALIBRATION_ENTRIES} />
          <SelfCompetitionAlerts alerts={MOCK_SELF_COMPETITION_ALERTS} />
        </div>
      </div>
    </div>
  );
}
