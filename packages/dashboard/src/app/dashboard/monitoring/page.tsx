'use client';

import { useState, useEffect, useCallback } from 'react';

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
  accuracy: number; // Spearman ρ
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

export default function MonitoringPage() {
  const [apiHealth, setApiHealth] = useState<'healthy' | 'degraded' | 'down'>('healthy');
  const [services, setServices] = useState<ServiceStatus[]>(mockServices);
  const [requestData] = useState(generateRequestData);
  const [ciseJobs] = useState<CISEJob[]>(mockCISEJobs);
  const [slowRequests] = useState<SlowRequest[]>(mockSlowRequests);
  const [llmUsage] = useState<LLMUsage[]>(mockLLMUsage);
  const [shadowStats] = useState<ShadowStats>(mockShadowStats);
  const [lastHealthCheck, setLastHealthCheck] = useState<Date>(new Date());

  const checkHealth = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/health', {
        method: 'GET',
        cache: 'no-store',
      });
      if (response.ok) {
        setApiHealth('healthy');
      } else if (response.status >= 500) {
        setApiHealth('down');
      } else {
        setApiHealth('degraded');
      }
    } catch {
      setApiHealth('down');
    }
    setLastHealthCheck(new Date());

    // Simulate service status updates
    setServices(prev => prev.map(s => ({
      ...s,
      latency: Math.max(10, (s.latency || 50) + Math.floor(Math.random() * 20) - 10),
      lastCheck: new Date().toISOString(),
    })));
  }, []);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatTimestamp = (ts: string) => {
    return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  const maxRequests = Math.max(...requestData.map(d => d.requests));
  const totalCost = llmUsage.reduce((sum, u) => sum + u.estimatedCost, 0);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold gradient-text">System Monitoring</h1>
          <p className="text-text-secondary mt-2">
            Real-time health status and performance metrics
          </p>
        </div>
        <div className="text-right">
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full ${
            apiHealth === 'healthy' ? 'bg-emerald-500/10 text-emerald-400' :
            apiHealth === 'degraded' ? 'bg-amber-500/10 text-amber-400' :
            'bg-red-500/10 text-red-400'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              apiHealth === 'healthy' ? 'bg-emerald-400' :
              apiHealth === 'degraded' ? 'bg-amber-400' :
              'bg-red-400'
            } animate-pulse`} />
            API {apiHealth === 'healthy' ? 'Healthy' : apiHealth === 'degraded' ? 'Degraded' : 'Down'}
          </div>
          <p className="text-text-muted text-xs mt-1">
            Last check: {lastHealthCheck.toLocaleTimeString()}
          </p>
        </div>
      </div>

      {/* Service Status Grid */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Service Status</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {services.map(service => (
            <div
              key={service.name}
              className="card p-4 flex items-center justify-between"
            >
              <div>
                <h3 className="font-medium text-text-primary">{service.name}</h3>
                <p className="text-text-muted text-sm">
                  {service.latency ? `${service.latency}ms` : 'N/A'}
                </p>
              </div>
              <span className={`w-3 h-3 rounded-full ${
                service.status === 'healthy' ? 'bg-emerald-400' :
                service.status === 'degraded' ? 'bg-amber-400' :
                service.status === 'down' ? 'bg-red-400' :
                'bg-gray-400'
              }`} />
            </div>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Request Volume Chart */}
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Request Volume (Last 24h)</h2>
          <div className="h-48 flex items-end gap-1">
            {requestData.map((d, i) => (
              <div key={i} className="flex-1 flex flex-col items-center">
                <div
                  className="w-full bg-primary/60 rounded-t hover:bg-primary transition-colors"
                  style={{ height: `${(d.requests / maxRequests) * 100}%` }}
                  title={`${d.requests} requests`}
                />
                {i % 4 === 0 && (
                  <span className="text-xs text-text-muted mt-1">{d.hour}:00</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Error Rate Chart */}
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Error Rate (Last 24h)</h2>
          <div className="h-48 flex items-end gap-1">
            {requestData.map((d, i) => {
              const errorRate = d.requests > 0 ? (d.errors / d.requests) * 100 : 0;
              return (
                <div key={i} className="flex-1 flex flex-col items-center">
                  <div
                    className={`w-full rounded-t ${
                      errorRate > 10 ? 'bg-red-500/60 hover:bg-red-500' :
                      errorRate > 5 ? 'bg-amber-500/60 hover:bg-amber-500' :
                      'bg-emerald-500/60 hover:bg-emerald-500'
                    } transition-colors`}
                    style={{ height: `${Math.max(errorRate * 5, 2)}%` }}
                    title={`${errorRate.toFixed(1)}% error rate`}
                  />
                  {i % 4 === 0 && (
                    <span className="text-xs text-text-muted mt-1">{d.hour}:00</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Slow Requests */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">Slow Requests (&gt;2s)</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Endpoint</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Method</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Duration</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Status</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Time</th>
              </tr>
            </thead>
            <tbody>
              {slowRequests.map(req => (
                <tr key={req.id} className="border-b border-border/50 hover:bg-card-hover">
                  <td className="py-3 px-4 font-mono text-sm">{req.endpoint}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      req.method === 'GET' ? 'bg-blue-500/10 text-blue-400' :
                      req.method === 'POST' ? 'bg-emerald-500/10 text-emerald-400' :
                      'bg-amber-500/10 text-amber-400'
                    }`}>
                      {req.method}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-amber-400 font-medium">
                    {formatDuration(req.duration)}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded text-xs ${
                      req.statusCode < 300 ? 'bg-emerald-500/10 text-emerald-400' :
                      req.statusCode < 500 ? 'bg-amber-500/10 text-amber-400' :
                      'bg-red-500/10 text-red-400'
                    }`}>
                      {req.statusCode}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-text-secondary text-sm">
                    {formatTimestamp(req.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CISE Jobs */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">Active CISE Jobs</h2>
        <div className="space-y-4">
          {ciseJobs.map(job => (
            <div key={job.id} className="p-4 bg-background rounded-lg border border-border">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm text-text-muted">{job.id}</span>
                  <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                    {job.category}
                  </span>
                  <span className={`px-2 py-1 rounded text-xs ${
                    job.status === 'running' ? 'bg-blue-500/10 text-blue-400' :
                    job.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' :
                    job.status === 'queued' ? 'bg-amber-500/10 text-amber-400' :
                    'bg-red-500/10 text-red-400'
                  }`}>
                    {job.status}
                  </span>
                </div>
                <span className="text-text-secondary text-sm">
                  {job.sourcesScraped} sources
                </span>
              </div>
              <div className="w-full bg-border rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${
                    job.status === 'completed' ? 'bg-emerald-500' :
                    job.status === 'failed' ? 'bg-red-500' :
                    'bg-primary'
                  }`}
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              <p className="text-text-muted text-xs mt-2">
                Started: {new Date(job.startedAt).toLocaleString('en-IN')}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* LLM Cost Tracker */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">LLM Cost Tracker</h2>
          <span className="text-2xl font-bold text-primary">
            ${totalCost.toFixed(2)}
            <span className="text-sm text-text-muted font-normal ml-1">today</span>
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {llmUsage.map(usage => (
            <div key={usage.model} className="p-4 bg-background rounded-lg border border-border">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium">{usage.model}</span>
                <span className="text-xs text-text-muted">{usage.provider}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-lg font-semibold text-text-primary">{usage.callsToday.toLocaleString()}</p>
                  <p className="text-xs text-text-muted">Calls</p>
                </div>
                <div>
                  <p className="text-lg font-semibold text-text-primary">{(usage.tokensUsed / 1000000).toFixed(2)}M</p>
                  <p className="text-xs text-text-muted">Tokens</p>
                </div>
                <div>
                  <p className="text-lg font-semibold text-primary">${usage.estimatedCost.toFixed(2)}</p>
                  <p className="text-xs text-text-muted">Cost</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Shadow Mode Stats */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">Shadow Mode Stats</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 bg-background rounded-lg border border-border text-center">
            <p className="text-3xl font-bold text-text-primary">{shadowStats.predictionsMade.toLocaleString()}</p>
            <p className="text-text-muted text-sm mt-1">Predictions Made</p>
          </div>
          <div className="p-4 bg-background rounded-lg border border-border text-center">
            <p className="text-3xl font-bold text-primary">ρ = {shadowStats.accuracy.toFixed(2)}</p>
            <p className="text-text-muted text-sm mt-1">Spearman Correlation</p>
          </div>
          <div className="p-4 bg-background rounded-lg border border-border text-center">
            <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full ${
              shadowStats.calibrationStatus === 'calibrated' ? 'bg-emerald-500/10 text-emerald-400' :
              shadowStats.calibrationStatus === 'calibrating' ? 'bg-blue-500/10 text-blue-400' :
              'bg-amber-500/10 text-amber-400'
            }`}>
              {shadowStats.calibrationStatus === 'calibrated' && (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              )}
              {shadowStats.calibrationStatus.replace('_', ' ')}
            </span>
            <p className="text-text-muted text-sm mt-2">Calibration Status</p>
          </div>
          <div className="p-4 bg-background rounded-lg border border-border text-center">
            <p className="text-lg font-medium text-text-primary">
              {new Date(shadowStats.lastCalibration).toLocaleDateString('en-IN')}
            </p>
            <p className="text-text-muted text-sm mt-1">Last Calibration</p>
          </div>
        </div>
      </div>
    </div>
  );
}
