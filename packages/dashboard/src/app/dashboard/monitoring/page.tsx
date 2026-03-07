'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getSystemHealth, type SystemHealthResponse } from '@/lib/api';

// Types
interface ServiceStatus {
  name: string;
  status: 'healthy' | 'degraded' | 'down' | 'unknown';
  latency?: number;
  lastCheck: string;
}

interface CISEJob {
  id: string;
  category: string;
  status: 'running' | 'completed' | 'failed' | 'queued';
  progress: number;
  startedAt: string;
  sourcesScraped: number;
}

interface SlowRequest {
  id: string;
  endpoint: string;
  method: string;
  duration: number;
  timestamp: string;
  statusCode: number;
}

interface LLMUsage {
  model: string;
  provider: string;
  callsToday: number;
  tokensUsed: number;
  estimatedCost: number;
}

interface ShadowStats {
  predictionsMade: number;
  accuracy: number;
  calibrationStatus: 'calibrating' | 'calibrated' | 'needs_recalibration';
  lastCalibration: string;
}

// Mock data generators
const generateRequestData = () => {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  return hours.map(h => ({
    hour: h,
    requests: Math.floor(Math.random() * 1000) + 200,
    errors: Math.floor(Math.random() * 50),
  }));
};

const mockServices: ServiceStatus[] = [
  { name: 'D1 Database', status: 'healthy', latency: 12, lastCheck: new Date().toISOString() },
  { name: 'R2 Storage', status: 'healthy', latency: 45, lastCheck: new Date().toISOString() },
  { name: 'Neon PostgreSQL', status: 'healthy', latency: 28, lastCheck: new Date().toISOString() },
  { name: 'Supabase Auth', status: 'healthy', latency: 89, lastCheck: new Date().toISOString() },
  { name: 'OpenAI API', status: 'healthy', latency: 234, lastCheck: new Date().toISOString() },
  { name: 'Anthropic API', status: 'degraded', latency: 1250, lastCheck: new Date().toISOString() },
  { name: 'Google AI API', status: 'healthy', latency: 156, lastCheck: new Date().toISOString() },
];

const mockCISEJobs: CISEJob[] = [
  { id: 'job_001', category: 'beauty', status: 'running', progress: 67, startedAt: new Date(Date.now() - 3600000).toISOString(), sourcesScraped: 234 },
  { id: 'job_002', category: 'electronics', status: 'running', progress: 23, startedAt: new Date(Date.now() - 1800000).toISOString(), sourcesScraped: 89 },
  { id: 'job_003', category: 'fashion', status: 'queued', progress: 0, startedAt: new Date().toISOString(), sourcesScraped: 0 },
  { id: 'job_004', category: 'home', status: 'completed', progress: 100, startedAt: new Date(Date.now() - 7200000).toISOString(), sourcesScraped: 456 },
];

const mockSlowRequests: SlowRequest[] = [
  { id: '1', endpoint: '/api/v1/cise/extract', method: 'POST', duration: 4523, timestamp: new Date(Date.now() - 300000).toISOString(), statusCode: 200 },
  { id: '2', endpoint: '/api/v1/strategy/generate', method: 'POST', duration: 3201, timestamp: new Date(Date.now() - 600000).toISOString(), statusCode: 200 },
  { id: '3', endpoint: '/api/v1/predictions/batch', method: 'POST', duration: 2890, timestamp: new Date(Date.now() - 900000).toISOString(), statusCode: 200 },
  { id: '4', endpoint: '/api/v1/cise/scrape/amazon', method: 'POST', duration: 2456, timestamp: new Date(Date.now() - 1200000).toISOString(), statusCode: 504 },
];

const mockLLMUsage: LLMUsage[] = [
  { model: 'gpt-4-turbo', provider: 'OpenAI', callsToday: 1234, tokensUsed: 2456789, estimatedCost: 78.50 },
  { model: 'claude-3-sonnet', provider: 'Anthropic', callsToday: 567, tokensUsed: 890123, estimatedCost: 26.70 },
  { model: 'gemini-pro', provider: 'Google', callsToday: 234, tokensUsed: 456789, estimatedCost: 11.40 },
];

const mockShadowStats: ShadowStats = {
  predictionsMade: 12456,
  accuracy: 0.72,
  calibrationStatus: 'calibrated',
  lastCalibration: new Date(Date.now() - 86400000).toISOString(),
};

// ============================================================================
// DATA FETCHING HOOK
// ============================================================================

interface MonitoringData {
  apiHealth: 'healthy' | 'degraded' | 'down';
  services: ServiceStatus[];
  lastHealthCheck: Date;
  isLoading: boolean;
  isRefreshing: boolean;
  isUsingMockData: boolean;
}

function useMonitoringData(): MonitoringData {
  const [data, setData] = useState<MonitoringData>({
    apiHealth: 'healthy',
    services: mockServices,
    lastHealthCheck: new Date(),
    isLoading: true,
    isRefreshing: false,
    isUsingMockData: true,
  });
  const isFirstFetch = useRef(true);

  const fetchHealthData = useCallback(async () => {
    // Show refreshing state for subsequent fetches
    if (!isFirstFetch.current) {
      setData((prev) => ({ ...prev, isRefreshing: true }));
    }

    try {
      const response = await getSystemHealth();

      if (response.success && response.data) {
        const healthData = response.data;

        // Map API health checks to service statuses
        const updatedServices: ServiceStatus[] = mockServices.map((service) => {
          // Try to find matching check from API response
          const checkKey = Object.keys(healthData.checks || {}).find(
            (key) => key.toLowerCase().includes(service.name.toLowerCase().split(' ')[0])
          );

          return {
            ...service,
            status: checkKey
              ? (healthData.checks[checkKey] as ServiceStatus['status'])
              : service.status,
            lastCheck: healthData.timestamp || new Date().toISOString(),
            // Simulate latency variance for visual feedback
            latency: Math.max(10, (service.latency || 50) + Math.floor(Math.random() * 20) - 10),
          };
        });

        setData({
          apiHealth: healthData.status,
          services: updatedServices,
          lastHealthCheck: new Date(),
          isLoading: false,
          isRefreshing: false,
          isUsingMockData: false,
        });
      } else {
        // API call failed - use mock data
        console.warn('Health API unavailable, using mock data');
        setData((prev) => ({
          ...prev,
          isLoading: false,
          isRefreshing: false,
          isUsingMockData: true,
          lastHealthCheck: new Date(),
        }));
      }
    } catch {
      // Network error - fall back to mock data
      console.warn('Health API unavailable, using mock data');
      setData((prev) => ({
        ...prev,
        apiHealth: 'down',
        isLoading: false,
        isRefreshing: false,
        isUsingMockData: true,
        lastHealthCheck: new Date(),
      }));
    }

    isFirstFetch.current = false;
  }, []);

  useEffect(() => {
    fetchHealthData();

    // Poll every 30 seconds
    const interval = setInterval(fetchHealthData, 30000);
    return () => clearInterval(interval);
  }, [fetchHealthData]);

  return data;
}

export default function MonitoringPage() {
  const {
    apiHealth,
    services,
    lastHealthCheck,
    isLoading,
    isRefreshing,
    isUsingMockData,
  } = useMonitoringData();

  const [requestData] = useState(generateRequestData);
  const [ciseJobs] = useState<CISEJob[]>(mockCISEJobs);
  const [slowRequests] = useState<SlowRequest[]>(mockSlowRequests);
  const [llmUsage] = useState<LLMUsage[]>(mockLLMUsage);
  const [shadowStats] = useState<ShadowStats>(mockShadowStats);

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatTimestamp = (ts: string) => {
    return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  const maxRequests = Math.max(...requestData.map(d => d.requests));
  const totalCost = llmUsage.reduce((sum, u) => sum + u.estimatedCost, 0);

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="space-y-8 animate-pulse">
        {/* Header skeleton */}
        <div className="flex items-center justify-between">
          <div>
            <div className="h-9 w-64 bg-[color:var(--color-surface-2)] rounded-lg" />
            <div className="h-5 w-48 bg-[color:var(--color-surface-2)] rounded mt-2" />
          </div>
          <div className="h-10 w-32 bg-[color:var(--color-surface-2)] rounded-full" />
        </div>

        {/* Service grid skeleton */}
        <div>
          <div className="h-7 w-32 bg-[color:var(--color-surface-2)] rounded mb-4" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(7)].map((_, i) => (
              <div
                key={i}
                className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-4 h-16"
              />
            ))}
          </div>
        </div>

        {/* Charts skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6 h-64" />
          <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6 h-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-semibold text-gradient">System Monitoring</h1>
          <p className="text-[color:var(--color-text-secondary)] mt-2 flex items-center gap-2">
            Real-time health status and performance metrics
            {isUsingMockData && (
              <span className="px-2 py-0.5 text-xs bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)] rounded">
                Demo Mode
              </span>
            )}
          </p>
        </div>
        <div className="text-right">
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full ${
            apiHealth === 'healthy' ? 'bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)]' :
            apiHealth === 'degraded' ? 'bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)]' :
            'bg-[color:var(--color-error-subtle)] text-[color:var(--color-error)]'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              apiHealth === 'healthy' ? 'bg-[color:var(--color-success)]' :
              apiHealth === 'degraded' ? 'bg-[color:var(--color-warning)]' :
              'bg-[color:var(--color-error)]'
            } animate-pulse`} />
            <span className="font-medium">API {apiHealth === 'healthy' ? 'Healthy' : apiHealth === 'degraded' ? 'Degraded' : 'Down'}</span>
            {isRefreshing && (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            )}
          </div>
          <p className="text-[color:var(--color-text-muted)] text-xs mt-1">
            Last check: {lastHealthCheck.toLocaleTimeString()}
          </p>
        </div>
      </div>

      {/* Service Status Grid */}
      <div>
        <h2 className="text-xl font-display font-semibold text-[color:var(--color-text-primary)] mb-4">Service Status</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {services.map(service => (
            <div
              key={service.name}
              className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-4 flex items-center justify-between hover:border-[color:var(--color-border)] transition-colors duration-200"
            >
              <div>
                <h3 className="font-medium text-[color:var(--color-text-primary)]">{service.name}</h3>
                <p className="text-[color:var(--color-text-muted)] text-sm tabular-nums">
                  {service.latency ? `${service.latency}ms` : 'N/A'}
                </p>
              </div>
              <span className={`w-3 h-3 rounded-full ${
                service.status === 'healthy' ? 'bg-[color:var(--color-success)]' :
                service.status === 'degraded' ? 'bg-[color:var(--color-warning)]' :
                service.status === 'down' ? 'bg-[color:var(--color-error)]' :
                'bg-[color:var(--color-text-muted)]'
              }`} />
            </div>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Request Volume Chart */}
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
          <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-4">Request Volume (Last 24h)</h2>
          <div className="h-48 flex items-end gap-1">
            {requestData.map((d, i) => (
              <div key={i} className="flex-1 flex flex-col items-center">
                <div
                  className="w-full bg-[color:var(--color-primary)]/60 rounded-t hover:bg-[color:var(--color-primary)] transition-colors duration-200"
                  style={{ height: `${(d.requests / maxRequests) * 100}%` }}
                  title={`${d.requests} requests`}
                />
                {i % 4 === 0 && (
                  <span className="text-xs text-[color:var(--color-text-muted)] mt-1 tabular-nums">{d.hour}:00</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Error Rate Chart */}
        <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
          <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-4">Error Rate (Last 24h)</h2>
          <div className="h-48 flex items-end gap-1">
            {requestData.map((d, i) => {
              const errorRate = d.requests > 0 ? (d.errors / d.requests) * 100 : 0;
              return (
                <div key={i} className="flex-1 flex flex-col items-center">
                  <div
                    className={`w-full rounded-t transition-colors duration-200 ${
                      errorRate > 10 ? 'bg-[color:var(--color-error)]/60 hover:bg-[color:var(--color-error)]' :
                      errorRate > 5 ? 'bg-[color:var(--color-warning)]/60 hover:bg-[color:var(--color-warning)]' :
                      'bg-[color:var(--color-success)]/60 hover:bg-[color:var(--color-success)]'
                    }`}
                    style={{ height: `${Math.max(errorRate * 5, 2)}%` }}
                    title={`${errorRate.toFixed(1)}% error rate`}
                  />
                  {i % 4 === 0 && (
                    <span className="text-xs text-[color:var(--color-text-muted)] mt-1 tabular-nums">{d.hour}:00</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Slow Requests */}
      <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
        <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-4">Slow Requests (&gt;2s)</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[color:var(--color-border)]">
                <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Endpoint</th>
                <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Method</th>
                <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Duration</th>
                <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Status</th>
                <th className="text-left py-3 px-4 text-[color:var(--color-text-secondary)] font-medium text-sm">Time</th>
              </tr>
            </thead>
            <tbody>
              {slowRequests.map(req => (
                <tr key={req.id} className="border-b border-[color:var(--color-border-subtle)] hover:bg-[color:var(--color-surface-hover)] transition-colors duration-150">
                  <td className="py-3 px-4 font-mono text-sm text-[color:var(--color-text-primary)]">{req.endpoint}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      req.method === 'GET' ? 'bg-[color:var(--color-secondary)]/10 text-[color:var(--color-secondary)]' :
                      req.method === 'POST' ? 'bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)]' :
                      'bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)]'
                    }`}>
                      {req.method}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[color:var(--color-warning)] font-medium tabular-nums">
                    {formatDuration(req.duration)}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      req.statusCode < 300 ? 'bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)]' :
                      req.statusCode < 500 ? 'bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)]' :
                      'bg-[color:var(--color-error-subtle)] text-[color:var(--color-error)]'
                    }`}>
                      {req.statusCode}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[color:var(--color-text-secondary)] text-sm tabular-nums">
                    {formatTimestamp(req.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CISE Jobs */}
      <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
        <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-4">Active CISE Jobs</h2>
        <div className="space-y-4">
          {ciseJobs.map(job => (
            <div key={job.id} className="p-4 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)]">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm text-[color:var(--color-text-muted)]">{job.id}</span>
                  <span className="badge badge-primary">
                    {job.category}
                  </span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    job.status === 'running' ? 'bg-[color:var(--color-secondary)]/10 text-[color:var(--color-secondary)]' :
                    job.status === 'completed' ? 'bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)]' :
                    job.status === 'queued' ? 'bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)]' :
                    'bg-[color:var(--color-error-subtle)] text-[color:var(--color-error)]'
                  }`}>
                    {job.status}
                  </span>
                </div>
                <span className="text-[color:var(--color-text-secondary)] text-sm tabular-nums">
                  {job.sourcesScraped} sources
                </span>
              </div>
              <div className="w-full bg-[color:var(--color-border)] rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${
                    job.status === 'completed' ? 'bg-[color:var(--color-success)]' :
                    job.status === 'failed' ? 'bg-[color:var(--color-error)]' :
                    'bg-[color:var(--color-primary)]'
                  }`}
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              <p className="text-[color:var(--color-text-muted)] text-xs mt-2">
                Started: {new Date(job.startedAt).toLocaleString('en-IN')}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* LLM Cost Tracker */}
      <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)]">LLM Cost Tracker</h2>
          <span className="text-2xl font-display font-bold text-[color:var(--color-primary)]">
            ${totalCost.toFixed(2)}
            <span className="text-sm text-[color:var(--color-text-muted)] font-normal ml-1">today</span>
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {llmUsage.map(usage => (
            <div key={usage.model} className="p-4 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)]">
              <div className="flex items-center justify-between mb-3">
                <span className="font-medium text-[color:var(--color-text-primary)]">{usage.model}</span>
                <span className="text-xs text-[color:var(--color-text-muted)]">{usage.provider}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-lg font-semibold text-[color:var(--color-text-primary)] tabular-nums">{usage.callsToday.toLocaleString()}</p>
                  <p className="text-xs text-[color:var(--color-text-muted)]">Calls</p>
                </div>
                <div>
                  <p className="text-lg font-semibold text-[color:var(--color-text-primary)] tabular-nums">{(usage.tokensUsed / 1000000).toFixed(2)}M</p>
                  <p className="text-xs text-[color:var(--color-text-muted)]">Tokens</p>
                </div>
                <div>
                  <p className="text-lg font-semibold text-[color:var(--color-primary)] tabular-nums">${usage.estimatedCost.toFixed(2)}</p>
                  <p className="text-xs text-[color:var(--color-text-muted)]">Cost</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Shadow Mode Stats */}
      <div className="bg-[color:var(--color-surface-1)] border border-[color:var(--color-border-subtle)] rounded-xl p-6">
        <h2 className="text-lg font-display font-semibold text-[color:var(--color-text-primary)] mb-4">Shadow Mode Stats</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)] text-center">
            <p className="text-3xl font-display font-bold text-[color:var(--color-text-primary)] tabular-nums">{shadowStats.predictionsMade.toLocaleString()}</p>
            <p className="text-[color:var(--color-text-muted)] text-sm mt-1">Predictions Made</p>
          </div>
          <div className="p-4 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)] text-center">
            <p className="text-3xl font-display font-bold text-[color:var(--color-primary)]">ρ = {shadowStats.accuracy.toFixed(2)}</p>
            <p className="text-[color:var(--color-text-muted)] text-sm mt-1">Spearman Correlation</p>
          </div>
          <div className="p-4 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)] text-center">
            <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${
              shadowStats.calibrationStatus === 'calibrated' ? 'bg-[color:var(--color-success-subtle)] text-[color:var(--color-success)]' :
              shadowStats.calibrationStatus === 'calibrating' ? 'bg-[color:var(--color-secondary)]/10 text-[color:var(--color-secondary)]' :
              'bg-[color:var(--color-warning-subtle)] text-[color:var(--color-warning)]'
            }`}>
              {shadowStats.calibrationStatus === 'calibrated' && (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              )}
              {shadowStats.calibrationStatus.replace('_', ' ')}
            </span>
            <p className="text-[color:var(--color-text-muted)] text-sm mt-2">Calibration Status</p>
          </div>
          <div className="p-4 bg-[color:var(--color-surface-2)] rounded-xl border border-[color:var(--color-border-subtle)] text-center">
            <p className="text-lg font-medium text-[color:var(--color-text-primary)]">
              {new Date(shadowStats.lastCalibration).toLocaleDateString('en-IN')}
            </p>
            <p className="text-[color:var(--color-text-muted)] text-sm mt-1">Last Calibration</p>
          </div>
        </div>
      </div>
    </div>
  );
}
