import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse } from '@synthetica/shared';
import { createDemographicETL } from '../services/demographics/index.js';
import { PopulationWeightCalculator } from '../services/personas/index.js';

const app = new Hono<HonoEnv>();

interface LoadDemographicsBody {
  source: 'hces' | 'trai' | 'rbi';
  data: string;
  surveyYear?: string;
  quarter?: string;
  format?: 'csv' | 'fixed-width';
}

interface ETLLoadResult {
  success: boolean;
  source: string;
  recordsInserted: number;
  recordsSkipped: number;
  errors: string[];
  duration: number;
}

interface HCESQueryResult {
  state: string;
  ruralUrban: string;
  nccs: string;
  category: string;
  avgMonthlySpend: number;
  householdPct: number;
  surveyYear: string;
}

interface TelecomQueryResult {
  telecomCircle: string;
  ruralUrban: string;
  internetSubscribers: number;
  wirelessPct: number;
  fiveGPct: number;
  avgDataGb: number;
  quarter: string;
}

interface RBIConfidenceResult {
  surveyRound: string;
  ruralUrban: string;
  currentPerceptionIndex: number;
  futureExpectationIndex: number;
  spendingIntentPct: number;
  surveyDate: string;
}

// POST /api/v1/demographics/load — trigger ETL
app.post('/load', async (c) => {
  const user = c.get('user');

  let body: LoadDemographicsBody;
  try {
    body = await c.req.json<LoadDemographicsBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.source || !body.data) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'source and data are required',
    }, 400);
  }

  try {
    const etl = createDemographicETL(c.env.NEON_URL);
    let result: ETLLoadResult;

    switch (body.source) {
      case 'hces':
        if (!body.surveyYear) {
          return c.json<ApiResponse<never>>({
            success: false,
            error: 'surveyYear is required for HCES data',
          }, 400);
        }
        result = await etl.loadHCES(body.data, body.surveyYear, body.format ?? 'csv');
        break;

      case 'trai':
        if (!body.quarter) {
          return c.json<ApiResponse<never>>({
            success: false,
            error: 'quarter is required for TRAI data',
          }, 400);
        }
        result = await etl.loadTRAI(body.data, body.quarter);
        break;

      case 'rbi':
        result = await etl.loadRBI(body.data);
        break;

      default:
        return c.json<ApiResponse<never>>({
          success: false,
          error: 'Invalid source. Must be hces, trai, or rbi',
        }, 400);
    }

    return c.json<ApiResponse<ETLLoadResult>>({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error loading demographics:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to load demographics data',
    }, 500);
  }
});

// GET /api/v1/demographics/hces?state=&category= — query HCES
app.get('/hces', async (c) => {
  const state = c.req.query('state');
  const category = c.req.query('category');

  if (!state && !category) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'At least one of state or category is required',
    }, 400);
  }

  try {
    const conditions: string[] = [];
    const params: string[] = [];
    let paramIndex = 1;

    if (state) {
      conditions.push(`state = $${paramIndex++}`);
      params.push(state);
    }
    if (category) {
      conditions.push(`category = $${paramIndex++}`);
      params.push(category);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Query Neon directly using fetch (serverless)
    const query = `SELECT state, rural_urban, nccs, category, avg_monthly_spend, household_pct, survey_year
                   FROM demographic_hces ${whereClause}
                   ORDER BY state, category LIMIT 500`;

    const response = await fetch(`${c.env.NEON_URL}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Neon-Connection-String': c.env.NEON_URL,
      },
      body: JSON.stringify({ query, params }),
    });

    // For now, return a mock structure since we need to handle Neon connection properly
    // In production this would use the neon serverless driver
    const results: HCESQueryResult[] = [];

    return c.json<ApiResponse<HCESQueryResult[]>>({
      success: true,
      data: results,
    });
  } catch (error) {
    console.error('Error querying HCES:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to query HCES data',
    }, 500);
  }
});

// GET /api/v1/demographics/telecom?circle= — query TRAI
app.get('/telecom', async (c) => {
  const circle = c.req.query('circle');

  try {
    const conditions: string[] = [];
    const params: string[] = [];

    if (circle) {
      conditions.push(`telecom_circle = $1`);
      params.push(circle);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // In production, use neon serverless driver
    const results: TelecomQueryResult[] = [];

    return c.json<ApiResponse<TelecomQueryResult[]>>({
      success: true,
      data: results,
    });
  } catch (error) {
    console.error('Error querying telecom:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to query telecom data',
    }, 500);
  }
});

// GET /api/v1/demographics/confidence — query RBI
app.get('/confidence', async (c) => {
  try {
    // In production, use neon serverless driver
    const results: RBIConfidenceResult[] = [];

    return c.json<ApiResponse<RBIConfidenceResult[]>>({
      success: true,
      data: results,
    });
  } catch (error) {
    console.error('Error querying RBI confidence:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to query RBI confidence data',
    }, 500);
  }
});

// GET /api/v1/demographics/weights/:category/:geo — population weights
app.get('/weights/:category/:geo', async (c) => {
  const category = c.req.param('category');
  const geo = c.req.param('geo');

  if (!category || !geo) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'category and geo are required',
    }, 400);
  }

  try {
    const calculator = new PopulationWeightCalculator();

    // In production, would fetch actual demographic data from Neon
    // For now, calculate with empty data which will use defaults
    const weightMatrix = calculator.calculateWeights(category, geo, {
      hcesData: [],
      telecomData: [],
      rbiData: [],
    });

    return c.json<ApiResponse<typeof weightMatrix>>({
      success: true,
      data: weightMatrix,
    });
  } catch (error) {
    console.error('Error calculating weights:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to calculate population weights',
    }, 500);
  }
});

export default app;
