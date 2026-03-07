// @ts-nocheck
import { Hono } from 'hono';
import { neon } from '@neondatabase/serverless';
import type { HonoEnv } from '../types.js';
import type { ApiResponse } from '@synthetica/shared';
import {
  ConceptPredictor,
  type CreativeBrief,
  type ConceptPredictionResult,
} from '../services/prediction/index.js';

const app = new Hono<HonoEnv>();

/**
 * Stored prediction record in the database
 */
interface StoredPrediction {
  id: string;
  sessionId: string | null;
  type: 'concept' | 'execution';
  brief: CreativeBrief;
  scores: ConceptPredictionResult['scores'];
  overallScore: number;
  gateRecommendation: ConceptPredictionResult['gateRecommendation'];
  gateReasoning: string;
  confidence: number;
  createdAt: string;
}

// ============================================
// Concept Prediction
// ============================================

/**
 * POST /predictions/concept - Run concept prediction
 *
 * Evaluates a creative concept and returns scores across multiple dimensions
 * with a go/no-go recommendation.
 */
app.post('/concept', async (c) => {
  let body: Partial<CreativeBrief>;
  try {
    body = await c.req.json<Partial<CreativeBrief>>();
  } catch {
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'Invalid JSON body',
      },
      400
    );
  }

  // Validate required fields
  if (!body.brand || typeof body.brand !== 'string') {
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'brand is required',
      },
      400
    );
  }

  if (!body.category || typeof body.category !== 'string') {
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'category is required',
      },
      400
    );
  }

  if (!body.targetAudience || typeof body.targetAudience !== 'string') {
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'targetAudience is required',
      },
      400
    );
  }

  if (!body.creativeConcept || typeof body.creativeConcept !== 'string') {
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'creativeConcept is required',
      },
      400
    );
  }

  if (!body.format || typeof body.format !== 'string') {
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'format is required',
      },
      400
    );
  }

  const brief: CreativeBrief = {
    brand: body.brand,
    category: body.category,
    targetAudience: body.targetAudience,
    creativeConcept: body.creativeConcept,
    format: body.format,
    additionalContext: body.additionalContext,
  };

  try {
    // Run concept prediction
    const predictor = new ConceptPredictor(c.env);
    const result = await predictor.predict(brief);

    // Store result in Neon
    const sql = neon(c.env.NEON_URL);
    await sql`
      INSERT INTO predictions (
        id,
        session_id,
        type,
        brief,
        scores,
        overall_score,
        gate_recommendation,
        gate_reasoning,
        confidence,
        created_at
      )
      VALUES (
        ${result.id},
        ${null},
        ${'concept'},
        ${JSON.stringify(brief)},
        ${JSON.stringify(result.scores)},
        ${result.overallConceptScore},
        ${result.gateRecommendation},
        ${result.gateReasoning},
        ${result.confidence},
        ${result.createdAt}
      )
    `;

    return c.json<ApiResponse<ConceptPredictionResult>>(
      {
        success: true,
        data: result,
      },
      201
    );
  } catch (error) {
    console.error('Error running concept prediction:', error);
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to run concept prediction',
      },
      500
    );
  }
});

// ============================================
// Get Prediction Result
// ============================================

/**
 * GET /predictions/:id - Get prediction result by ID
 *
 * Retrieves a stored prediction result from the database.
 */
app.get('/:id', async (c) => {
  const predictionId = c.req.param('id');

  if (!predictionId) {
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'Prediction ID is required',
      },
      400
    );
  }

  try {
    const sql = neon(c.env.NEON_URL);
    const rows = await sql`
      SELECT
        id,
        session_id,
        type,
        brief,
        scores,
        overall_score,
        gate_recommendation,
        gate_reasoning,
        confidence,
        created_at
      FROM predictions
      WHERE id = ${predictionId}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return c.json<ApiResponse<never>>(
        {
          success: false,
          error: 'Prediction not found',
        },
        404
      );
    }

    const row = rows[0]!;
    const prediction: StoredPrediction = {
      id: String(row['id']),
      sessionId: row['session_id'] ? String(row['session_id']) : null,
      type: row['type'] as 'concept' | 'execution',
      brief: row['brief'] as CreativeBrief,
      scores: row['scores'] as ConceptPredictionResult['scores'],
      overallScore: Number(row['overall_score']),
      gateRecommendation: row['gate_recommendation'] as ConceptPredictionResult['gateRecommendation'],
      gateReasoning: String(row['gate_reasoning']),
      confidence: Number(row['confidence']),
      createdAt: String(row['created_at']),
    };

    return c.json<ApiResponse<StoredPrediction>>({
      success: true,
      data: prediction,
    });
  } catch (error) {
    console.error('Error fetching prediction:', error);
    return c.json<ApiResponse<never>>(
      {
        success: false,
        error: 'Failed to fetch prediction',
      },
      500
    );
  }
});

export default app;
