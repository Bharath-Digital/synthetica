/**
 * Gate Logic (Two-Stage Prediction Gates)
 *
 * Provides gate functions for the two-stage prediction system:
 * 1. conceptGate: Evaluates concept predictions before production
 * 2. executionGate: Evaluates executed creatives against concept scores
 *
 * Thresholds:
 * - Concept Gate: proceed > 70, revise 50-70, kill < 50
 * - Execution Gate: launch (concept > 70 AND execution > 70),
 *                   optimize (either 50-70), reshoot (either < 50)
 */

import type { ConceptPrediction } from './concept-predictor.js';
import type { ExecutionPrediction } from './execution-predictor.js';

/**
 * Concept gate decision
 */
export type ConceptGateDecision = 'proceed' | 'revise' | 'kill';

/**
 * Execution gate decision
 */
export type ExecutionGateDecision = 'launch' | 'optimize' | 'reshoot';

/**
 * Threshold configuration for concept gate
 */
export interface ConceptGateThresholds {
  /** Score above which concept should proceed to production (default: 70) */
  proceedThreshold: number;
  /** Score above which concept should be revised (default: 50) */
  reviseThreshold: number;
}

/**
 * Threshold configuration for execution gate
 */
export interface ExecutionGateThresholds {
  /** Minimum concept score to launch (default: 70) */
  conceptLaunchThreshold: number;
  /** Minimum execution score to launch (default: 70) */
  executionLaunchThreshold: number;
  /** Minimum score to optimize vs reshoot (default: 50) */
  optimizeThreshold: number;
}

/**
 * Concept gate result
 */
export interface ConceptGateResult {
  /** Gate decision */
  decision: ConceptGateDecision;
  /** Input concept score */
  conceptScore: number;
  /** Thresholds used */
  thresholds: ConceptGateThresholds;
  /** Reasoning for the decision */
  reasoning: string;
  /** Suggested next steps */
  nextSteps: string[];
}

/**
 * Execution gate result
 */
export interface ExecutionGateResult {
  /** Gate decision */
  decision: ExecutionGateDecision;
  /** Input concept score */
  conceptScore: number;
  /** Input execution score */
  executionScore: number;
  /** Delta between execution and concept */
  delta: number;
  /** Whether execution drift was detected */
  driftDetected: boolean;
  /** Thresholds used */
  thresholds: ExecutionGateThresholds;
  /** Reasoning for the decision */
  reasoning: string;
  /** Suggested next steps */
  nextSteps: string[];
}

/** Default concept gate thresholds */
const DEFAULT_CONCEPT_THRESHOLDS: ConceptGateThresholds = {
  proceedThreshold: 70,
  reviseThreshold: 50,
};

/** Default execution gate thresholds */
const DEFAULT_EXECUTION_THRESHOLDS: ExecutionGateThresholds = {
  conceptLaunchThreshold: 70,
  executionLaunchThreshold: 70,
  optimizeThreshold: 50,
};

/**
 * Evaluates a concept prediction against thresholds.
 *
 * @param conceptScore - The composite concept score (0-100)
 * @param thresholds - Optional custom thresholds
 * @returns ConceptGateResult with decision and reasoning
 *
 * @example
 * ```ts
 * const result = conceptGate(75);
 * // { decision: 'proceed', conceptScore: 75, ... }
 *
 * const result2 = conceptGate(55);
 * // { decision: 'revise', conceptScore: 55, ... }
 *
 * const result3 = conceptGate(40);
 * // { decision: 'kill', conceptScore: 40, ... }
 * ```
 */
export function conceptGate(
  conceptScore: number,
  thresholds?: Partial<ConceptGateThresholds>
): ConceptGateResult {
  const resolvedThresholds: ConceptGateThresholds = {
    ...DEFAULT_CONCEPT_THRESHOLDS,
    ...thresholds,
  };

  let decision: ConceptGateDecision;
  let reasoning: string;
  let nextSteps: string[];

  if (conceptScore > resolvedThresholds.proceedThreshold) {
    decision = 'proceed';
    reasoning = `Concept score (${conceptScore.toFixed(1)}) exceeds proceed threshold (${resolvedThresholds.proceedThreshold}). Strong creative potential - approved for production.`;
    nextSteps = [
      'Move to production briefing',
      'Assign to creative team',
      'Set up execution tracking',
    ];
  } else if (conceptScore >= resolvedThresholds.reviseThreshold) {
    decision = 'revise';
    reasoning = `Concept score (${conceptScore.toFixed(1)}) is between revise (${resolvedThresholds.reviseThreshold}) and proceed (${resolvedThresholds.proceedThreshold}) thresholds. Concept has potential but needs refinement.`;
    nextSteps = [
      'Review jury feedback for improvement areas',
      'Iterate on weak dimensions',
      'Re-evaluate after revisions',
    ];
  } else {
    decision = 'kill';
    reasoning = `Concept score (${conceptScore.toFixed(1)}) is below revise threshold (${resolvedThresholds.reviseThreshold}). Low creative potential - not recommended for production.`;
    nextSteps = [
      'Archive concept for learnings',
      'Generate alternative angles',
      'Consider different target personas',
    ];
  }

  return {
    decision,
    conceptScore,
    thresholds: resolvedThresholds,
    reasoning,
    nextSteps,
  };
}

/**
 * Evaluates an execution against both concept and execution scores.
 *
 * @param conceptScore - The original concept composite score (0-100)
 * @param executionScore - The execution quality score (0-100)
 * @param thresholds - Optional custom thresholds
 * @returns ExecutionGateResult with decision and reasoning
 *
 * @example
 * ```ts
 * // Both scores high - launch
 * const result = executionGate(80, 85);
 * // { decision: 'launch', ... }
 *
 * // Concept strong but execution weak - optimize
 * const result2 = executionGate(80, 55);
 * // { decision: 'optimize', ... }
 *
 * // Execution very weak - reshoot
 * const result3 = executionGate(75, 40);
 * // { decision: 'reshoot', ... }
 * ```
 */
export function executionGate(
  conceptScore: number,
  executionScore: number,
  thresholds?: Partial<ExecutionGateThresholds>
): ExecutionGateResult {
  const resolvedThresholds: ExecutionGateThresholds = {
    ...DEFAULT_EXECUTION_THRESHOLDS,
    ...thresholds,
  };

  const delta = executionScore - conceptScore;
  const driftDetected = delta < -10; // Significant negative drift

  let decision: ExecutionGateDecision;
  let reasoning: string;
  let nextSteps: string[];

  // Decision logic
  const conceptPasses = conceptScore > resolvedThresholds.conceptLaunchThreshold;
  const executionPasses = executionScore > resolvedThresholds.executionLaunchThreshold;
  const conceptOptimizable = conceptScore >= resolvedThresholds.optimizeThreshold;
  const executionOptimizable = executionScore >= resolvedThresholds.optimizeThreshold;

  if (conceptPasses && executionPasses) {
    // Both scores above launch thresholds
    decision = 'launch';
    reasoning = `Both concept (${conceptScore.toFixed(1)}) and execution (${executionScore.toFixed(1)}) scores exceed launch thresholds. Ready for campaign deployment.`;
    nextSteps = [
      'Finalize media buy',
      'Set up A/B test variants',
      'Prepare performance tracking',
    ];
  } else if (!executionOptimizable) {
    // Execution score too low - need reshoot
    decision = 'reshoot';
    reasoning = `Execution score (${executionScore.toFixed(1)}) is below optimize threshold (${resolvedThresholds.optimizeThreshold}). Execution quality is too low for optimization.`;
    nextSteps = [
      'Review execution feedback',
      'Address technical/creative issues',
      'Brief production team for reshoot',
    ];

    if (driftDetected) {
      reasoning += ` Significant execution drift detected (${delta.toFixed(1)} points from concept).`;
      nextSteps.push('Realign execution with original concept strengths');
    }
  } else if (!conceptOptimizable) {
    // Concept score too low - should have been killed earlier
    decision = 'reshoot';
    reasoning = `Concept score (${conceptScore.toFixed(1)}) is below optimize threshold (${resolvedThresholds.optimizeThreshold}). This concept should have been revised or killed at Stage 1.`;
    nextSteps = [
      'Revisit concept strategy',
      'Generate alternative concepts',
      'Re-run Stage 1 gate',
    ];
  } else {
    // One or both in optimizable range
    decision = 'optimize';

    if (conceptPasses && !executionPasses) {
      reasoning = `Strong concept (${conceptScore.toFixed(1)}) but execution (${executionScore.toFixed(1)}) needs improvement. Optimize execution to match concept potential.`;
      nextSteps = [
        'Review execution quality gaps',
        'Apply targeted improvements',
        'Re-evaluate after optimization',
      ];
    } else if (!conceptPasses && executionPasses) {
      reasoning = `Execution quality (${executionScore.toFixed(1)}) is strong but concept (${conceptScore.toFixed(1)}) is moderate. Consider if execution quality compensates.`;
      nextSteps = [
        'Evaluate if execution salvages concept',
        'Consider limited test launch',
        'Monitor early performance closely',
      ];
    } else {
      reasoning = `Both concept (${conceptScore.toFixed(1)}) and execution (${executionScore.toFixed(1)}) are in optimizable range. Needs improvement before launch.`;
      nextSteps = [
        'Prioritize higher-impact improvements',
        'Consider partial reshoot or edit',
        'Re-evaluate after changes',
      ];
    }

    if (driftDetected) {
      reasoning += ` Execution drift detected (${delta.toFixed(1)} points from concept) - production may have deviated from brief.`;
      nextSteps.push('Align execution closer to original brief');
    }
  }

  return {
    decision,
    conceptScore,
    executionScore,
    delta: Math.round(delta * 10) / 10,
    driftDetected,
    thresholds: resolvedThresholds,
    reasoning,
    nextSteps,
  };
}

/**
 * Evaluates a full ConceptPrediction through the concept gate.
 *
 * @param prediction - The concept prediction to gate
 * @param thresholds - Optional custom thresholds
 * @returns ConceptGateResult
 */
export function gateConceptPrediction(
  prediction: ConceptPrediction,
  thresholds?: Partial<ConceptGateThresholds>
): ConceptGateResult {
  return conceptGate(prediction.compositeScore, thresholds);
}

/**
 * Evaluates a full ExecutionPrediction through the execution gate.
 *
 * @param prediction - The execution prediction to gate
 * @param thresholds - Optional custom thresholds
 * @returns ExecutionGateResult
 */
export function gateExecutionPrediction(
  prediction: ExecutionPrediction,
  thresholds?: Partial<ExecutionGateThresholds>
): ExecutionGateResult {
  return executionGate(
    prediction.conceptPrediction.compositeScore,
    prediction.executionScore,
    thresholds
  );
}

/**
 * Batch gate multiple concept predictions.
 *
 * @param predictions - Array of concept predictions
 * @param thresholds - Optional custom thresholds
 * @returns Object with categorized predictions
 */
export function batchConceptGate(
  predictions: ConceptPrediction[],
  thresholds?: Partial<ConceptGateThresholds>
): {
  proceed: ConceptPrediction[];
  revise: ConceptPrediction[];
  kill: ConceptPrediction[];
  results: Map<string, ConceptGateResult>;
} {
  const proceed: ConceptPrediction[] = [];
  const revise: ConceptPrediction[] = [];
  const kill: ConceptPrediction[] = [];
  const results = new Map<string, ConceptGateResult>();

  for (const prediction of predictions) {
    const result = gateConceptPrediction(prediction, thresholds);
    results.set(prediction.cellId, result);

    switch (result.decision) {
      case 'proceed':
        proceed.push(prediction);
        break;
      case 'revise':
        revise.push(prediction);
        break;
      case 'kill':
        kill.push(prediction);
        break;
    }
  }

  return { proceed, revise, kill, results };
}

/**
 * Batch gate multiple execution predictions.
 *
 * @param predictions - Array of execution predictions
 * @param thresholds - Optional custom thresholds
 * @returns Object with categorized predictions
 */
export function batchExecutionGate(
  predictions: ExecutionPrediction[],
  thresholds?: Partial<ExecutionGateThresholds>
): {
  launch: ExecutionPrediction[];
  optimize: ExecutionPrediction[];
  reshoot: ExecutionPrediction[];
  results: Map<string, ExecutionGateResult>;
} {
  const launch: ExecutionPrediction[] = [];
  const optimize: ExecutionPrediction[] = [];
  const reshoot: ExecutionPrediction[] = [];
  const results = new Map<string, ExecutionGateResult>();

  for (const prediction of predictions) {
    const result = gateExecutionPrediction(prediction, thresholds);
    results.set(prediction.conceptPrediction.cellId, result);

    switch (result.decision) {
      case 'launch':
        launch.push(prediction);
        break;
      case 'optimize':
        optimize.push(prediction);
        break;
      case 'reshoot':
        reshoot.push(prediction);
        break;
    }
  }

  return { launch, optimize, reshoot, results };
}
