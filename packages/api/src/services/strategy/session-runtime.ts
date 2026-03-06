import type { StrategySession } from '@synthetica/shared';
import type {
  SessionResult,
  SessionStage,
} from '../prediction/session-orchestrator.js';

export interface StrategySessionEvent {
  event: 'progress' | 'completed' | 'failed';
  stage: SessionStage;
  progress: number;
  message: string;
  timestamp: string;
  payload?: Record<string, unknown>;
}

export interface StrategySessionRuntime {
  sessionId: string;
  stage: SessionStage;
  progress: number;
  message: string;
  status: StrategySession['status'];
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  error?: string;
  results?: SessionResult;
  events: StrategySessionEvent[];
}

const runtimes = new Map<string, StrategySessionRuntime>();

export function createStrategySessionRuntime(session: StrategySession): StrategySessionRuntime {
  const runtime: StrategySessionRuntime = {
    sessionId: session.id,
    stage: 'initializing',
    progress: 0,
    message: 'Session queued',
    status: session.status,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };

  runtimes.set(session.id, runtime);
  return runtime;
}

export function getStrategySessionRuntime(sessionId: string): StrategySessionRuntime | null {
  return runtimes.get(sessionId) ?? null;
}

export function updateStrategySessionRuntime(
  sessionId: string,
  event: StrategySessionEvent,
  status: StrategySession['status']
): StrategySessionRuntime | null {
  const runtime = runtimes.get(sessionId);
  if (!runtime) {
    return null;
  }

  runtime.stage = event.stage;
  runtime.progress = event.progress;
  runtime.message = event.message;
  runtime.status = status;
  runtime.updatedAt = event.timestamp;
  runtime.events.push(event);

  if (event.event === 'completed' || event.event === 'failed') {
    runtime.completedAt = event.timestamp;
  }

  if (event.event === 'failed') {
    runtime.error = event.message;
  }

  return runtime;
}

export function completeStrategySessionRuntime(
  sessionId: string,
  results: SessionResult
): StrategySessionRuntime | null {
  const runtime = runtimes.get(sessionId);
  if (!runtime) {
    return null;
  }

  runtime.results = results;
  return updateStrategySessionRuntime(
    sessionId,
    {
      event: 'completed',
      stage: 'completed',
      progress: 100,
      message: 'Strategy session completed',
      timestamp: new Date().toISOString(),
      payload: {
        totalCost: results.totalCost,
        duration: results.duration,
      },
    },
    'completed'
  );
}

export function failStrategySessionRuntime(
  sessionId: string,
  message: string
): StrategySessionRuntime | null {
  return updateStrategySessionRuntime(
    sessionId,
    {
      event: 'failed',
      stage: 'failed',
      progress: 100,
      message,
      timestamp: new Date().toISOString(),
    },
    'failed'
  );
}

export function resetStrategySessionRuntime(sessionId: string): void {
  runtimes.delete(sessionId);
}
