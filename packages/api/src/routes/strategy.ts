import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse, StrategySession, CreateSessionInput, Prediction } from '@synthetica/shared';
import { generateId, DEFAULT_FORMATS, DEFAULT_JURY_SIZE } from '@synthetica/shared';
import { createStrategySession, getStrategySessionById } from '../db/d1.js';

const app = new Hono<HonoEnv>();

// POST /api/v1/strategy/session - Create a new strategy session
app.post('/session', async (c) => {
  const user = c.get('user');

  let body: CreateSessionInput;
  try {
    body = await c.req.json<CreateSessionInput>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.brandId || typeof body.brandId !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Brand ID is required',
    }, 400);
  }

  try {
    const session: StrategySession = {
      id: generateId(),
      brandId: body.brandId,
      type: body.type || 'full_strategy',
      status: 'queued',
      theme: body.theme || null,
      anglesCount: 0,
      formats: body.formats || DEFAULT_FORMATS,
      personasCount: 0,
      jurySize: body.jurySize || DEFAULT_JURY_SIZE,
      llmCostUsd: 0,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    await createStrategySession(c.env.SYNTHETICA_DB, session);

    return c.json<ApiResponse<StrategySession>>({
      success: true,
      data: session,
    }, 201);
  } catch (error) {
    console.error('Error creating strategy session:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create strategy session',
    }, 500);
  }
});

// GET /api/v1/strategy/:sessionId - Get strategy session
app.get('/:sessionId', async (c) => {
  const sessionId = c.req.param('sessionId');

  try {
    const session = await getStrategySessionById(c.env.SYNTHETICA_DB, sessionId);

    if (!session) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Session not found',
      }, 404);
    }

    return c.json<ApiResponse<StrategySession>>({
      success: true,
      data: session,
    });
  } catch (error) {
    console.error('Error fetching session:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch session',
    }, 500);
  }
});

// GET /api/v1/strategy/:sessionId/matrix - Get strategy matrix (predictions)
app.get('/:sessionId/matrix', async (c) => {
  const sessionId = c.req.param('sessionId');

  // Mock strategy matrix response
  const predictions: Prediction[] = [
    {
      id: generateId(),
      sessionId,
      angle: 'Value Champion',
      format: 'static_image',
      personaType: 'price_conscious_millennial',
      stage: 'awareness',
      score: 8.5,
      compositeScore: 82.3,
      percentileRank: 0.85,
      juryConsensus: 0.78,
      juryDetails: {
        votes: [
          { personaId: 'p1', score: 9, reasoning: 'Clear value proposition resonates strongly' },
          { personaId: 'p2', score: 8, reasoning: 'Good but needs more emotional appeal' },
        ],
        consensusReason: 'Strong value messaging aligns with price-sensitive segment',
        dissent: ['Some felt the message was too generic'],
      },
      briefCard: {
        headline: 'Premium Quality, Smart Price',
        bodyCopy: 'Why pay more when you can get the best? Our products deliver exceptional quality at prices that make sense.',
        cta: 'Shop Smart Today',
        visualDirection: 'Clean, minimalist product shot with price comparison visual element',
        toneNotes: 'Confident but not arrogant. Emphasize smart decision-making.',
      },
      actualPerformance: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      sessionId,
      angle: 'Trust Builder',
      format: 'video_15s',
      personaType: 'family_decision_maker',
      stage: 'consideration',
      score: 7.8,
      compositeScore: 76.5,
      percentileRank: 0.72,
      juryConsensus: 0.82,
      juryDetails: {
        votes: [
          { personaId: 'p3', score: 8, reasoning: 'Trust is key for family purchases' },
          { personaId: 'p4', score: 7.5, reasoning: 'Would want to see more social proof' },
        ],
        consensusReason: 'Family-centric messaging builds necessary trust',
        dissent: [],
      },
      briefCard: {
        headline: 'Trusted by 10 Lakh Families',
        bodyCopy: 'Join the families who trust us for quality. Real reviews from real customers.',
        cta: 'See What Families Say',
        visualDirection: 'Warm family scene with product integration. Testimonial overlay.',
        toneNotes: 'Warm, reassuring, authentic. Let customers speak.',
      },
      actualPerformance: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      sessionId,
      angle: 'Festival Ready',
      format: 'carousel',
      personaType: 'festival_shopper',
      stage: 'conversion',
      score: 9.2,
      compositeScore: 88.7,
      percentileRank: 0.92,
      juryConsensus: 0.91,
      juryDetails: {
        votes: [
          { personaId: 'p5', score: 9.5, reasoning: 'Perfect timing and messaging' },
          { personaId: 'p6', score: 9, reasoning: 'Festive energy drives action' },
        ],
        consensusReason: 'Strong seasonal relevance with compelling offers',
        dissent: [],
      },
      briefCard: {
        headline: 'Diwali Special: Extra Sparkle, Extra Savings',
        bodyCopy: 'Celebrate bigger this year with exclusive festive offers. Limited time only!',
        cta: 'Grab Festive Deals',
        visualDirection: 'Vibrant festive colors (gold, orange, red). Product with diyas/lights.',
        toneNotes: 'Celebratory, urgent but joyful. Create FOMO with positivity.',
      },
      actualPerformance: null,
      createdAt: new Date().toISOString(),
    },
  ];

  return c.json<ApiResponse<{ sessionId: string; predictions: Prediction[] }>>({
    success: true,
    data: {
      sessionId,
      predictions,
    },
  });
});

export default app;
