'use client';

import { useEffect, useState } from 'react';

interface ScanJob {
  id: string;
  pageId: string;
  status: string;
  postsFound: number;
  mediaDownloaded: number;
  error?: string | null;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

interface ScanProgressProps {
  jobs: ScanJob[];
  onRefresh: () => void;
  onCancel: (jobId: string) => void;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, { bg: string; text: string; pulse?: boolean }> = {
    pending: { bg: '#fef3c7', text: '#92400e' },
    processing: { bg: '#dbeafe', text: '#1e40af', pulse: true },
    completed: { bg: '#d1fae5', text: '#065f46' },
    failed: { bg: '#fee2e2', text: '#991b1b' },
    cancelled: { bg: '#f3f4f6', text: '#6b7280' },
  };
  const c = colors[status] || colors.cancelled;

  return (
    <span style={{
      display: 'inline-block', padding: '2px 10px', borderRadius: '9999px',
      fontSize: '0.75rem', fontWeight: 600, background: c.bg, color: c.text,
      animation: c.pulse ? 'pulse 2s cubic-bezier(0.4,0,0.6,1) infinite' : undefined,
    }}>
      {status}
    </span>
  );
}

function formatDuration(start?: string | null, end?: string | null): string {
  if (!start) return '—';
  const s = new Date(start).getTime();
  const e = end ? new Date(end).getTime() : Date.now();
  const diffMs = e - s;
  const mins = Math.floor(diffMs / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export default function ScanProgress({ jobs, onRefresh, onCancel }: ScanProgressProps) {
  const hasActiveJobs = jobs.some(j => j.status === 'processing' || j.status === 'pending');

  // Auto-refresh every 10s when jobs are active
  useEffect(() => {
    if (!hasActiveJobs) return;
    const interval = setInterval(onRefresh, 10000);
    return () => clearInterval(interval);
  }, [hasActiveJobs, onRefresh]);

  if (!jobs.length) {
    return (
      <div style={{
        padding: '32px', textAlign: 'center',
        color: 'var(--color-text-secondary, #9ca3af)',
        border: '1px dashed var(--color-border, #e5e7eb)',
        borderRadius: '12px',
      }}>
        <p style={{ margin: 0, fontWeight: 500 }}>No scan jobs</p>
        <p style={{ margin: '4px 0 0', fontSize: '0.875rem' }}>
          Add a page or trigger a batch scan to start.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: '12px',
      }}>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>
          Scan Queue {hasActiveJobs && '🔄'}
        </h3>
        <button onClick={onRefresh} style={{
          padding: '6px 16px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 500,
          border: '1px solid var(--color-border, #e5e7eb)',
          background: 'var(--color-bg-secondary, #f9fafb)',
          color: 'var(--color-text-primary)', cursor: 'pointer',
        }}>
          Refresh
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {jobs.map((job) => (
          <div key={job.id} style={{
            display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
            borderRadius: '10px', border: '1px solid var(--color-border, #e5e7eb)',
            background: 'var(--color-bg-primary, #fff)',
            flexWrap: 'wrap',
          }}>
            <StatusBadge status={job.status} />
            <span style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', minWidth: '120px' }}>
              Page: {job.pageId.slice(0, 12)}…
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              📄 {job.postsFound} posts
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              📥 {job.mediaDownloaded} media
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              ⏱ {formatDuration(job.startedAt, job.completedAt)}
            </span>
            {job.error && (
              <span title={job.error} style={{
                fontSize: '0.75rem', color: '#ef4444', maxWidth: '200px',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                ❌ {job.error}
              </span>
            )}
            {(job.status === 'pending' || job.status === 'processing') && (
              <button onClick={() => onCancel(job.id)} style={{
                marginLeft: 'auto', padding: '4px 12px', borderRadius: '6px',
                fontSize: '0.75rem', border: '1px solid #fca5a5',
                background: '#fff1f2', color: '#dc2626', cursor: 'pointer',
              }}>
                Cancel
              </button>
            )}
          </div>
        ))}
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
