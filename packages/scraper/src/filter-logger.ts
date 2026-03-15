import type { FilterOutcome, ViralFilterConfig } from './viral-filter.js';

type FilterMode = ViralFilterConfig['mode'];

interface EngagementTotals {
  likes: number;
  shares: number;
  comments: number;
}

/**
 * Summary statistics captured for a single viral filter scrape session.
 */
export interface FilterStats {
  pageName: string;
  pageUrl: string;
  mode: FilterMode;
  totalFound: number;
  passed: number;
  overridden: number;
  skipped: number;
  quarantined: number;
  avgEngagementPassed: EngagementTotals;
  avgEngagementSkipped: EngagementTotals;
  earlyTermination: boolean;
  earlyTerminationAt?: number;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
}

/**
 * Engagement snapshot recorded for an individual filter decision.
 */
export interface FilterLoggerEngagement {
  likes: number;
  shares: number;
  comments: number;
}

/**
 * Tracks viral filter decisions during a scrape session and formats a final summary.
 */
export class FilterLogger {
  private readonly stats: FilterStats;
  private readonly passedEngagements: FilterLoggerEngagement[] = [];
  private readonly skippedEngagements: FilterLoggerEngagement[] = [];
  private readonly startTime: number;
  private finalized = false;

  /**
   * Create a session logger for one scraped Facebook page.
   *
   * @param pageName Human-readable page name.
   * @param pageUrl Canonical page URL being scraped.
   * @param mode Viral filter mode used for the session.
   */
  constructor(pageName: string, pageUrl: string, mode: FilterMode) {
    this.startTime = Date.now();
    this.stats = {
      pageName,
      pageUrl,
      mode,
      totalFound: 0,
      passed: 0,
      overridden: 0,
      skipped: 0,
      quarantined: 0,
      avgEngagementPassed: emptyTotals(),
      avgEngagementSkipped: emptyTotals(),
      earlyTermination: false,
      startedAt: new Date().toISOString(),
    };
  }

  /**
   * Record a single filter outcome and its engagement metrics.
   *
   * @param outcome Decision emitted by the viral filter.
   * @param engagement Engagement values for the evaluated post.
   */
  record(outcome: FilterOutcome, engagement: FilterLoggerEngagement): void {
    this.finalized = false;
    this.stats.completedAt = undefined;
    this.stats.durationMs = undefined;

    this.stats.totalFound += 1;

    switch (outcome) {
      case 'pass':
        this.stats.passed += 1;
        this.passedEngagements.push(engagement);
        break;
      case 'override':
        this.stats.overridden += 1;
        this.passedEngagements.push(engagement);
        break;
      case 'skip':
        this.stats.skipped += 1;
        this.skippedEngagements.push(engagement);
        break;
      case 'quarantine':
        this.stats.quarantined += 1;
        break;
      default:
        assertNever(outcome);
    }
  }

  /**
   * Mark the session as terminated early after a given post number.
   *
   * @param atPostNumber One-based post number where termination was triggered.
   */
  markEarlyTermination(atPostNumber: number): void {
    this.stats.earlyTermination = true;
    this.stats.earlyTerminationAt = atPostNumber;
  }

  /**
   * Return the combined pass and override rate as a percentage.
   */
  get passRate(): number {
    if (this.stats.totalFound === 0) {
      return 0;
    }

    return ((this.stats.passed + this.stats.overridden) / this.stats.totalFound) * 100;
  }

  /**
   * Return `true` when the pass rate is unexpectedly low for a meaningful sample size.
   */
  get isPassRateSuspicious(): boolean {
    return this.stats.totalFound >= 20 && this.passRate < 5;
  }

  /**
   * Return `true` when the pass rate is unexpectedly high for a meaningful sample size.
   */
  get isPassRateHigh(): boolean {
    return this.stats.totalFound >= 20 && this.passRate > 60;
  }

  /**
   * Finalize the session and return an immutable snapshot of the stats.
   */
  finalize(): FilterStats {
    if (!this.finalized) {
      this.stats.completedAt = new Date().toISOString();
      this.stats.durationMs = Date.now() - this.startTime;
      this.stats.avgEngagementPassed = averageEngagement(this.passedEngagements);
      this.stats.avgEngagementSkipped = averageEngagement(this.skippedEngagements);
      this.finalized = true;
    }

    return {
      ...this.stats,
      avgEngagementPassed: { ...this.stats.avgEngagementPassed },
      avgEngagementSkipped: { ...this.stats.avgEngagementSkipped },
    };
  }

  /**
   * Format the finalized stats as a multi-line console summary.
   */
  formatSummary(): string {
    const summary = this.finalize();
    const passRate = this.passRate.toFixed(1);
    const lines = [
      `[scrape-summary] Page: ${summary.pageName} | Mode: ${summary.mode}`,
      `  Posts found: ${summary.totalFound} | Passed: ${summary.passed} (${passRate}%) | Overridden: ${summary.overridden}`,
      `  Skipped: ${summary.skipped} | Quarantined: ${summary.quarantined}`,
      `  Avg engagement (passed): likes=${summary.avgEngagementPassed.likes} shares=${summary.avgEngagementPassed.shares} comments=${summary.avgEngagementPassed.comments}`,
      `  Avg engagement (skipped): likes=${summary.avgEngagementSkipped.likes} shares=${summary.avgEngagementSkipped.shares} comments=${summary.avgEngagementSkipped.comments}`,
    ];

    if (summary.earlyTermination) {
      lines.push(`  Early termination: Yes (at post #${summary.earlyTerminationAt})`);
    }

    if (this.isPassRateSuspicious) {
      lines.push(`  WARNING: Pass rate ${passRate}% is suspiciously low; check filter thresholds`);
    }

    if (this.isPassRateHigh) {
      lines.push(`  WARNING: Pass rate ${passRate}% is suspiciously high; filter may not be working`);
    }

    return lines.join('\n');
  }
}

function emptyTotals(): EngagementTotals {
  return {
    likes: 0,
    shares: 0,
    comments: 0,
  };
}

function averageEngagement(engagements: readonly FilterLoggerEngagement[]): EngagementTotals {
  if (engagements.length === 0) {
    return emptyTotals();
  }

  const totals = engagements.reduce<EngagementTotals>(
    (sum, engagement) => ({
      likes: sum.likes + engagement.likes,
      shares: sum.shares + engagement.shares,
      comments: sum.comments + engagement.comments,
    }),
    emptyTotals(),
  );

  return {
    likes: Math.round(totals.likes / engagements.length),
    shares: Math.round(totals.shares / engagements.length),
    comments: Math.round(totals.comments / engagements.length),
  };
}

function assertNever(value: never): never {
  throw new Error(`Unhandled filter outcome: ${String(value)}`);
}
