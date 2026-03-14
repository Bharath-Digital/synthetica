'use client';

import { useState, useEffect, useCallback } from 'react';

interface CrawlJob {
  id: string;
  pageId: string;
  pageName: string;
  pageUrl: string;
  status: 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  phase: 'discovery' | 'chain' | 'posts' | 'done';
  reelsFound: number;
  reelsTarget: number;
  instancesUsed: number;
  consecutiveEmpty: number;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

interface CrawlSummary {
  running: number;
  queued: number;
  completed: number;
  totalCrawlJobs: number;
  totalReelsFromCrawls: number;
  totalPostsInDb: number;
}

interface CrawlStatusProps {
  apiUrl: string;
  authToken: string;
  onRefresh?: () => void;
}

const phaseLabels: Record<string, string> = {
  discovery: '🔍 Discovering reels',
  chain: '🔗 Chain crawling',
  posts: '📄 Scraping posts',
  done: '✅ Complete',
};

const statusColors: Record<string, { bg: string; text: string; pulse?: boolean }> = {
  queued: { bg: '#fef3c7', text: '#92400e' },
  running: { bg: '#dbeafe', text: '#1e40af', pulse: true },
  paused: { bg: '#e5e7eb', text: '#374151' },
  completed: { bg: '#d1fae5', text: '#065f46' },
  failed: { bg: '#fee2e2', text: '#991b1b' },
  cancelled: { bg: '#f3f4f6', text: '#6b7280' },
};

function ProgressBar({ percentage, color }: { percentage: number; color: string }) {
  return (
    <div style={{
      width: '100%', height: '8px', borderRadius: '4px',
      background: 'var(--color-bg-tertiary, #f3f4f6)', overflow: 'hidden',
    }}>
      <div style={{
        width: `${percentage}%`, height: '100%', borderRadius: '4px',
        background: color,
        transition: 'width 0.5s ease',
      }} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const c = statusColors[status] || statusColors.cancelled;
  return (
    <span style={{
      display: 'inline-block', padding: '2px 10px', borderRadius: '9999px',
      fontSize: '0.7rem', fontWeight: 600, background: c.bg, color: c.text,
      animation: c.pulse ? 'crawl-pulse 2s cubic-bezier(0.4,0,0.6,1) infinite' : undefined,
    }}>
      {status}
    </span>
  );
}

function formatDuration(startedAt: string | null, completedAt: string | null): string {
  if (!startedAt) return '—';
  const start = new Date(startedAt).getTime();
  const end = completedAt ? new Date(completedAt).getTime() : Date.now();
  const mins = Math.floor((end - start) / 60000);
  const secs = Math.floor(((end - start) % 60000) / 1000);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export default function CrawlStatus({ apiUrl, authToken, onRefresh }: CrawlStatusProps) {
  const [jobs, setJobs] = useState<CrawlJob[]>([]);
  const [summary, setSummary] = useState<CrawlSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const headers = { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' };

  const fetchData = useCallback(async () => {
    try {
      const [jobsRes, summaryRes] = await Promise.all([
        fetch(`${apiUrl}/crawl/jobs`, { headers }),
        fetch(`${apiUrl}/crawl/summary`, { headers }),
      ]);

      if (jobsRes.ok) {
        const data = await jobsRes.json();
        setJobs(data.data?.jobs || []);
      }
      if (summaryRes.ok) {
        const data = await summaryRes.json();
        setSummary(data.data || null);
      }
      setError(null);
    } catch (err) {
      setError('Failed to load crawl status');
    } finally {
      setLoading(false);
    }
  }, [apiUrl, authToken]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Auto-refresh every 15s if there are active jobs
  const hasActive = jobs.some(j => j.status === 'running' || j.status === 'queued');
  useEffect(() => {
    if (!hasActive) return;
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [hasActive, fetchData]);

  const handleStartBatch = async () => {
    try {
      const res = await fetch(`${apiUrl}/crawl/jobs/batch`, {
        method: 'POST', headers,
        body: JSON.stringify({ reelsTarget: 200 }),
      });
      if (res.ok) {
        fetchData();
        onRefresh?.();
      }
    } catch (err) {
      setError('Failed to start batch crawl');
    }
  };

  const handleCancel = async (jobId: string) => {
    try {
      await fetch(`${apiUrl}/crawl/jobs/${jobId}`, { method: 'DELETE', headers });
      fetchData();
    } catch (err) {
      setError('Failed to cancel job');
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '32px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
        Loading crawl status...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Summary Cards */}
      {summary && (
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
          gap: '12px',
        }}>
          {[
            { label: 'Running', value: summary.running, color: '#3b82f6', icon: '🔄' },
            { label: 'Queued', value: summary.queued, color: '#f59e0b', icon: '⏳' },
            { label: 'Completed', value: summary.completed, color: '#10b981', icon: '✅' },
            { label: 'Total Reels', value: summary.totalReelsFromCrawls, color: '#8b5cf6', icon: '🎬' },
            { label: 'Posts in DB', value: summary.totalPostsInDb, color: '#6366f1', icon: '📊' },
          ].map(stat => (
            <div key={stat.label} style={{
              padding: '16px', borderRadius: '12px',
              border: '1px solid var(--color-border, #e5e7eb)',
              background: 'var(--color-bg-primary, #fff)',
              textAlign: 'center',
            }}>
              <div style={{ fontSize: '1.5rem', marginBottom: '4px' }}>{stat.icon}</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: stat.color }}>{stat.value}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{stat.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button onClick={handleStartBatch} style={{
          padding: '10px 24px', borderRadius: '10px', border: 'none',
          background: 'var(--color-accent, #6366f1)', color: '#fff',
          fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer',
        }}>
          🚀 Crawl All Pages
        </button>
        <button onClick={fetchData} style={{
          padding: '10px 20px', borderRadius: '10px',
          border: '1px solid var(--color-border, #e5e7eb)',
          background: 'var(--color-bg-secondary, #f9fafb)',
          color: 'var(--color-text-primary)', fontSize: '0.9rem',
          cursor: 'pointer', fontWeight: 500,
        }}>
          🔄 Refresh
        </button>
        {hasActive && (
          <span style={{
            fontSize: '0.8rem', color: 'var(--color-text-secondary)',
            animation: 'crawl-pulse 2s infinite',
          }}>
            Auto-refreshing every 15s...
          </span>
        )}
      </div>

      {error && (
        <div style={{
          padding: '12px 16px', borderRadius: '8px', fontSize: '0.85rem',
          background: '#fef2f2', color: '#991b1b',
          border: '1px solid #fecaca',
        }}>
          ❌ {error}
        </div>
      )}

      {/* Job List */}
      {jobs.length === 0 ? (
        <div style={{
          padding: '40px', textAlign: 'center',
          border: '1px dashed var(--color-border, #e5e7eb)',
          borderRadius: '12px', color: 'var(--color-text-secondary)',
        }}>
          <p style={{ margin: 0, fontWeight: 500, fontSize: '1rem' }}>No crawl jobs yet</p>
          <p style={{ margin: '8px 0 0', fontSize: '0.875rem' }}>
            Click &quot;Crawl All Pages&quot; to start scraping reels from your monitored pages.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {jobs.map(job => {
            const percentage = job.reelsTarget > 0
              ? Math.min(100, Math.round((job.reelsFound / job.reelsTarget) * 100))
              : 0;
            const progressColor = job.status === 'completed' ? '#10b981'
              : job.status === 'failed' ? '#ef4444'
              : '#6366f1';

            return (
              <div key={job.id} style={{
                padding: '16px 20px', borderRadius: '12px',
                border: '1px solid var(--color-border, #e5e7eb)',
                background: 'var(--color-bg-primary, #fff)',
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  marginBottom: '10px', flexWrap: 'wrap', gap: '8px',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{job.pageName}</span>
                    <StatusBadge status={job.status} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      {phaseLabels[job.phase] || job.phase}
                    </span>
                    {(job.status === 'queued' || job.status === 'running') && (
                      <button onClick={() => handleCancel(job.id)} style={{
                        padding: '4px 12px', borderRadius: '6px', fontSize: '0.75rem',
                        border: '1px solid #fca5a5', background: '#fff1f2',
                        color: '#dc2626', cursor: 'pointer',
                      }}>
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                <ProgressBar percentage={percentage} color={progressColor} />

                <div style={{
                  display: 'flex', justifyContent: 'space-between', marginTop: '8px',
                  fontSize: '0.8rem', color: 'var(--color-text-secondary)',
                  flexWrap: 'wrap', gap: '8px',
                }}>
                  <span>🎬 {job.reelsFound}/{job.reelsTarget} reels ({percentage}%)</span>
                  <span>🔄 {job.instancesUsed} instances</span>
                  <span>⏱ {formatDuration(job.startedAt, job.completedAt)}</span>
                </div>

                {job.error && (
                  <div style={{
                    marginTop: '8px', padding: '8px 12px', borderRadius: '6px',
                    background: '#fef2f2', fontSize: '0.8rem', color: '#991b1b',
                  }}>
                    ❌ {job.error}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <style>{`
        @keyframes crawl-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
