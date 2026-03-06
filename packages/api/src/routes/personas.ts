import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse, PersonaConfig, CISEPackData } from '@synthetica/shared';
import {
  PersonaGenerator,
  JuryManager,
  PopulationWeightCalculator,
  type JuryAssemblyResult,
  type CalibrationHistoryEntry,
} from '../services/personas/index.js';

const app = new Hono<HonoEnv>();

interface GeneratePersonasBody {
  category: string;
  geo: string;
  cisePackData?: CISEPackData;
  minPersonas?: number;
  maxPersonas?: number;
}

interface AssembleJuryBody {
  category: string;
  geo: string;
  sessionType?: 'strategy' | 'quick';
  targetSize?: number;
}

// GET /api/v1/personas/:category/:geo — get personas
app.get('/:category/:geo', async (c) => {
  const category = c.req.param('category');
  const geo = c.req.param('geo');

  if (!category || !geo) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'category and geo are required',
    }, 400);
  }

  try {
    // Query personas from D1 database
    const results = await c.env.SYNTHETICA_DB
      .prepare(
        'SELECT id, category, geo, persona_json, demographic_source, accuracy_tier, calibration_score FROM personas WHERE category = ? AND geo = ? LIMIT 50'
      )
      .bind(category, geo)
      .all<{
        id: string;
        category: string;
        geo: string;
        persona_json: string;
        demographic_source: string;
        accuracy_tier: string;
        calibration_score: number | null;
      }>();

    const personas: PersonaConfig[] = results.results.map((row) => ({
      id: row.id,
      category: row.category,
      geo: row.geo,
      personaJson: JSON.parse(row.persona_json),
      demographicSource: row.demographic_source as PersonaConfig['demographicSource'],
      accuracyTier: row.accuracy_tier as PersonaConfig['accuracyTier'],
      calibrationScore: row.calibration_score ?? undefined,
    }));

    return c.json<ApiResponse<PersonaConfig[]>>({
      success: true,
      data: personas,
    });
  } catch (error) {
    console.error('Error fetching personas:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch personas',
    }, 500);
  }
});

// POST /api/v1/personas/generate — generate personas
app.post('/generate', async (c) => {
  let body: GeneratePersonasBody;
  try {
    body = await c.req.json<GeneratePersonasBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.category || !body.geo) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'category and geo are required',
    }, 400);
  }

  try {
    // Create generator with options
    const generator = new PersonaGenerator({
      minPersonas: body.minPersonas ?? 15,
      maxPersonas: body.maxPersonas ?? 25,
      includeVoicePrompts: true,
    });

    // Create weight calculator
    const weightCalculator = new PopulationWeightCalculator();

    // Calculate weights (in production, fetch demographic data from Neon)
    const weightMatrix = weightCalculator.calculateWeights(body.category, body.geo, {
      hcesData: [],
      telecomData: [],
      rbiData: [],
    });

    // Default CISE pack data if not provided
    const cisePackData: CISEPackData = body.cisePackData ?? {
      painPoints: [],
      desires: [],
      triggers: [],
      objections: [],
      languagePatterns: [],
      competitors: [],
    };

    // Generate personas
    const personas = generator.generateJury(
      body.category,
      body.geo,
      cisePackData,
      weightMatrix
    );

    // Store in D1 database
    const insertStmt = c.env.SYNTHETICA_DB.prepare(
      `INSERT INTO personas (id, category, geo, persona_json, demographic_source, accuracy_tier, calibration_score)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    const insertions = personas.map((persona) =>
      insertStmt.bind(
        persona.id,
        persona.category,
        persona.geo,
        JSON.stringify(persona.personaJson),
        persona.demographicSource,
        persona.accuracyTier,
        persona.calibrationScore
      )
    );

    await c.env.SYNTHETICA_DB.batch(insertions);

    return c.json<ApiResponse<PersonaConfig[]>>({
      success: true,
      data: personas,
    }, 201);
  } catch (error) {
    console.error('Error generating personas:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate personas',
    }, 500);
  }
});

// POST /api/v1/personas/jury — assemble jury
app.post('/jury', async (c) => {
  let body: AssembleJuryBody;
  try {
    body = await c.req.json<AssembleJuryBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.category || !body.geo) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'category and geo are required',
    }, 400);
  }

  try {
    // Fetch available personas from D1
    const results = await c.env.SYNTHETICA_DB
      .prepare(
        'SELECT id, category, geo, persona_json, demographic_source, accuracy_tier, calibration_score FROM personas WHERE category = ? AND geo = ?'
      )
      .bind(body.category, body.geo)
      .all<{
        id: string;
        category: string;
        geo: string;
        persona_json: string;
        demographic_source: string;
        accuracy_tier: string;
        calibration_score: number | null;
      }>();

    const availablePersonas: PersonaConfig[] = results.results.map((row) => ({
      id: row.id,
      category: row.category,
      geo: row.geo,
      personaJson: JSON.parse(row.persona_json),
      demographicSource: row.demographic_source as PersonaConfig['demographicSource'],
      accuracyTier: row.accuracy_tier as PersonaConfig['accuracyTier'],
      calibrationScore: row.calibration_score ?? undefined,
    }));

    if (availablePersonas.length === 0) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'No personas available for this category and geo. Generate personas first.',
      }, 404);
    }

    // Assemble jury
    const juryManager = new JuryManager();
    const sessionType = body.sessionType ?? 'strategy';
    const targetSize = body.targetSize;

    const juryResult: JuryAssemblyResult = juryManager.assembleJury(
      availablePersonas,
      body.category,
      body.geo,
      sessionType
    );

    return c.json<ApiResponse<JuryAssemblyResult>>({
      success: true,
      data: juryResult,
    });
  } catch (error) {
    console.error('Error assembling jury:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to assemble jury',
    }, 500);
  }
});

// GET /api/v1/personas/:id/calibration — calibration history
app.get('/:id/calibration', async (c) => {
  const personaId = c.req.param('id');

  if (!personaId) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Persona ID is required',
    }, 400);
  }

  try {
    // Query calibration history from D1
    const results = await c.env.SYNTHETICA_DB
      .prepare(
        'SELECT timestamp, accuracy, calibration_score_after, source_id FROM persona_calibration_history WHERE persona_id = ? ORDER BY timestamp DESC LIMIT 50'
      )
      .bind(personaId)
      .all<{
        timestamp: string;
        accuracy: number;
        calibration_score_after: number;
        source_id: string;
      }>();

    const history: CalibrationHistoryEntry[] = results.results.map((row) => ({
      timestamp: row.timestamp,
      accuracy: row.accuracy,
      calibrationScoreAfter: row.calibration_score_after,
      sourceId: row.source_id,
    }));

    // Also get current persona details
    const persona = await c.env.SYNTHETICA_DB
      .prepare('SELECT id, calibration_score FROM personas WHERE id = ?')
      .bind(personaId)
      .first<{ id: string; calibration_score: number | null }>();

    if (!persona) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Persona not found',
      }, 404);
    }

    return c.json<ApiResponse<{
      personaId: string;
      currentCalibrationScore: number | null;
      history: CalibrationHistoryEntry[];
    }>>({
      success: true,
      data: {
        personaId: persona.id,
        currentCalibrationScore: persona.calibration_score,
        history,
      },
    });
  } catch (error) {
    console.error('Error fetching calibration history:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch calibration history',
    }, 500);
  }
});

export default app;
