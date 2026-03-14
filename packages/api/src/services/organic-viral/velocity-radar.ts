// @ts-nocheck
import type {
  OrganicViralVelocityPhase,
  OrganicViralVelocityRadar,
  OrganicViralVelocitySignal,
  OrganicViralVelocitySnapshot,
} from '@synthetica/shared';

const PEAK_SATURATION = 0.95;

interface SeriesPoint {
  timeHours: number;
  value: number;
  bucketAt: string;
}

interface LogisticFit {
  carryingCapacity: number;
  intercept: number;
  growthRate: number;
  error: number;
}

export interface BuildVelocityRadarInput {
  postId: number;
  likesCount: number;
  viewsCount: number;
  viewsEstimated?: boolean;
  snapshots: OrganicViralVelocitySnapshot[];
}

export function floorToQuarterHour(date: Date): Date {
  const copy = new Date(date);
  copy.setUTCSeconds(0, 0);
  const minutes = copy.getUTCMinutes();
  copy.setUTCMinutes(minutes - (minutes % 15));
  return copy;
}

export function buildVelocityRadar(input: BuildVelocityRadarInput): OrganicViralVelocityRadar {
  const snapshots = [...input.snapshots].sort(
    (left, right) => Date.parse(left.bucketAt) - Date.parse(right.bucketAt),
  );
  const signal = chooseSignal(snapshots, input.viewsCount);
  const series = buildSeries(snapshots, signal);
  const sampleCount = snapshots.length;
  const currentValue = signal === 'views' ? sanitizeMetric(input.viewsCount) : sanitizeMetric(input.likesCount);
  const recentSlope = estimateSlope(series.slice(-4));
  const olderSlope = estimateSlope(series.slice(-7, -3));
  const maxSlope = estimateMaxSlope(series);
  const fit = fitLogisticCurve(series);
  const saturation = fit ? clamp(currentValue / fit.carryingCapacity, 0, 1.25) : null;
  const phase = inferPhase({
    sampleCount,
    recentSlope,
    olderSlope,
    maxSlope,
    saturation,
    currentValue,
  });

  return {
    postId: input.postId,
    velocityScore: calculateVelocityScore({
      signal,
      sampleCount,
      currentValue,
      recentSlope,
      olderSlope,
      fit,
      phase,
    }),
    predictedPeak: predictPeakTimestamp(fit, series),
    phase,
    signal,
    currentLikesCount: sanitizeMetric(input.likesCount),
    currentViewsCount: sanitizeMetric(input.viewsCount),
    viewsEstimated: input.viewsEstimated ?? false,
    sampleCount,
    lastSnapshotAt: snapshots.at(-1)?.capturedAt ?? null,
    snapshots,
  };
}

function chooseSignal(
  snapshots: OrganicViralVelocitySnapshot[],
  currentViewsCount: number,
): OrganicViralVelocitySignal {
  if (sanitizeMetric(currentViewsCount) > 0) {
    return 'views';
  }

  return snapshots.some((snapshot) => sanitizeMetric(snapshot.viewsCount) > 0) ? 'views' : 'likes';
}

function buildSeries(
  snapshots: OrganicViralVelocitySnapshot[],
  signal: OrganicViralVelocitySignal,
): SeriesPoint[] {
  if (snapshots.length === 0) {
    return [];
  }

  const startTime = Date.parse(snapshots[0]!!.bucketAt);
  return snapshots.map((snapshot) => ({
    timeHours: (Date.parse(snapshot.bucketAt) - startTime) / (1000 * 60 * 60),
    value: signal === 'views' ? sanitizeMetric(snapshot.viewsCount) : sanitizeMetric(snapshot.likesCount),
    bucketAt: snapshot.bucketAt,
  }));
}

function estimateSlope(points: SeriesPoint[]): number {
  if (points.length < 2) {
    return 0;
  }

  const count = points.length;
  const meanX = points.reduce((sum, point) => sum + point.timeHours, 0) / count;
  const meanY = points.reduce((sum, point) => sum + point.value, 0) / count;
  let numerator = 0;
  let denominator = 0;

  for (const point of points) {
    const dx = point.timeHours - meanX;
    numerator += dx * (point.value - meanY);
    denominator += dx * dx;
  }

  if (denominator === 0) {
    return 0;
  }

  return numerator / denominator;
}

function estimateMaxSlope(points: SeriesPoint[]): number {
  if (points.length < 2) {
    return 0;
  }

  let maxSlope = 0;
  for (let index = 1; index < points.length; index += 1) {
    const dt = points[index].timeHours - points[index - 1].timeHours;
    if (dt <= 0) {
      continue;
    }

    const slope = (points[index].value - points[index - 1].value) / dt;
    if (slope > maxSlope) {
      maxSlope = slope;
    }
  }

  return maxSlope;
}

function fitLogisticCurve(points: SeriesPoint[]): LogisticFit | null {
  if (points.length < 3) {
    return null;
  }

  const currentValue = Math.max(...points.map((point) => point.value));
  if (currentValue <= 0) {
    return null;
  }

  const candidateFactors = [1.15, 1.35, 1.6, 1.9, 2.25, 2.75, 3.5, 4.5];
  let bestFit: LogisticFit | null = null;

  for (const factor of candidateFactors) {
    const carryingCapacity = Math.max(currentValue + 1, currentValue * factor);
    const transformed = points
      .filter((point) => point.value > 0 && point.value < carryingCapacity)
      .map((point) => ({
        x: point.timeHours,
        y: Math.log(point.value / (carryingCapacity - point.value)),
      }));

    if (transformed.length < 3) {
      continue;
    }

    const regression = linearRegression(transformed);
    if (!regression || regression.slope <= 0) {
      continue;
    }

    const error = rootMeanSquaredError(points, carryingCapacity, regression.intercept, regression.slope);
    if (!Number.isFinite(error)) {
      continue;
    }

    if (!bestFit || error < bestFit.error) {
      bestFit = {
        carryingCapacity,
        intercept: regression.intercept,
        growthRate: regression.slope,
        error,
      };
    }
  }

  return bestFit;
}

function linearRegression(
  points: Array<{ x: number; y: number }>,
): { intercept: number; slope: number } | null {
  if (points.length < 2) {
    return null;
  }

  const count = points.length;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / count;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / count;
  let numerator = 0;
  let denominator = 0;

  for (const point of points) {
    const dx = point.x - meanX;
    numerator += dx * (point.y - meanY);
    denominator += dx * dx;
  }

  if (denominator === 0) {
    return null;
  }

  const slope = numerator / denominator;
  const intercept = meanY - slope * meanX;
  return { intercept, slope };
}

function rootMeanSquaredError(
  points: SeriesPoint[],
  carryingCapacity: number,
  intercept: number,
  growthRate: number,
): number {
  let errorSum = 0;

  for (const point of points) {
    const predicted = carryingCapacity / (1 + Math.exp(-(intercept + growthRate * point.timeHours)));
    const error = predicted - point.value;
    errorSum += error * error;
  }

  return Math.sqrt(errorSum / points.length);
}

function inferPhase(input: {
  sampleCount: number;
  recentSlope: number;
  olderSlope: number;
  maxSlope: number;
  saturation: number | null;
  currentValue: number;
}): OrganicViralVelocityPhase {
  if (input.currentValue <= 0) {
    return 'declining';
  }

  if (input.sampleCount < 3) {
    return input.recentSlope > 0 ? 'rising' : 'declining';
  }

  const slopeRatio =
    input.maxSlope > 0 ? clamp(input.recentSlope / input.maxSlope, 0, 1) : input.recentSlope > 0 ? 1 : 0;
  const acceleration =
    input.olderSlope > 0
      ? (input.recentSlope - input.olderSlope) / input.olderSlope
      : input.recentSlope > 0
        ? 1
        : -1;

  if ((input.saturation !== null && input.saturation >= 0.93 && slopeRatio < 0.3) || acceleration < -0.45) {
    return 'declining';
  }

  if ((input.saturation !== null && input.saturation >= 0.8) || slopeRatio < 0.6 || acceleration < -0.1) {
    return 'peaking';
  }

  return 'rising';
}

function calculateVelocityScore(input: {
  signal: OrganicViralVelocitySignal;
  sampleCount: number;
  currentValue: number;
  recentSlope: number;
  olderSlope: number;
  fit: LogisticFit | null;
  phase: OrganicViralVelocityPhase;
}): number {
  if (input.currentValue <= 0) {
    return 0;
  }

  const relativeGrowthPerHour = (input.recentSlope / Math.max(input.currentValue, 1)) * 100;
  const slopeScore = clamp(relativeGrowthPerHour / 12, 0, 1);
  const acceleration =
    input.olderSlope > 0
      ? (input.recentSlope - input.olderSlope) / input.olderSlope
      : input.recentSlope > 0
        ? 1
        : 0;
  const accelerationScore = clamp((acceleration + 0.4) / 1.4, 0, 1);
  const headroomScore = input.fit
    ? clamp((input.fit.carryingCapacity - input.currentValue) / input.fit.carryingCapacity, 0, 1)
    : 0.35;
  const fitConfidence = input.fit
    ? clamp(1 - input.fit.error / Math.max(input.currentValue, 1), 0, 1)
    : clamp(input.sampleCount / 6, 0, 0.5);
  const sampleScore = clamp(input.sampleCount / 8, 0, 1);
  const signalMultiplier = input.signal === 'views' ? 1 : 0.82;

  let score = 100 * (
    0.42 * slopeScore +
    0.18 * accelerationScore +
    0.18 * headroomScore +
    0.12 * fitConfidence +
    0.1 * sampleScore
  ) * signalMultiplier;

  if (input.phase === 'peaking') {
    score = Math.min(score, 74);
  } else if (input.phase === 'declining') {
    score = Math.min(score, 38);
  }

  return Math.round(clamp(score, 0, 100));
}

function predictPeakTimestamp(fit: LogisticFit | null, points: SeriesPoint[]): string | null {
  if (!fit || points.length === 0) {
    return null;
  }

  const targetLogit = Math.log(PEAK_SATURATION / (1 - PEAK_SATURATION));
  const peakTimeHours = (targetLogit - fit.intercept) / fit.growthRate;
  if (!Number.isFinite(peakTimeHours)) {
    return null;
  }

  const startTime = Date.parse(points[0].bucketAt);
  if (Number.isNaN(startTime)) {
    return null;
  }

  const peakTimestamp = startTime + peakTimeHours * 60 * 60 * 1000;
  const lastTimestamp = Date.parse(points[points.length - 1].bucketAt);
  if (!Number.isFinite(peakTimestamp) || Number.isNaN(lastTimestamp)) {
    return null;
  }

  if (peakTimestamp < lastTimestamp) {
    return new Date(lastTimestamp).toISOString();
  }

  return new Date(peakTimestamp).toISOString();
}

function sanitizeMetric(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
