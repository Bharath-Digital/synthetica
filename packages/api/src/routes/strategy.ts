import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { HonoEnv } from '../types.js';
import type {
  ApiResponse,
  StrategySession,
  CreateSessionInput,
  Prediction,
  BriefCard,
} from '@synthetica/shared';
import {
  generateId,
  DEFAULT_FORMATS,
  DEFAULT_JURY_SIZE,
  SESSION_CREDIT_COSTS,
} from '@synthetica/shared';
import {
  createStrategySession,
  getStrategySessionById,
  updateStrategySessionStatus,
  getBrandById,
} from '../db/d1.js';

const app = new Hono<HonoEnv>();

// ============================================
// Session Management
// ============================================

// POST /strategy/sessions - Create a new strategy session (deducts credits)
app.post('/sessions', async (c) => {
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
    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, body.brandId);
    if (!brand) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Brand not found',
      }, 404);
    }

    if (brand.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    const sessionType = body.type || 'full_strategy';
    const creditCost = SESSION_CREDIT_COSTS[sessionType];

    // TODO(synthetica-backlog): Check and deduct credits using billing service
    // const creditManager = new CreditManager(c.env.SYNTHETICA_DB);
    // const credits = await creditManager.checkCredits(user.orgId);
    // if (credits.available < creditCost) {
    //   return c.json<ApiResponse<never>>({
    //     success: false,
    //     error: `Insufficient credits. Required: ${creditCost}, Available: ${credits.available}`,
    //   }, 402);
    // }
    // await creditManager.deductCredits(user.orgId, creditCost, `strategy_session:${sessionType}`);

    const session: StrategySession = {
      id: generateId(),
      brandId: body.brandId,
      type: sessionType,
      status: 'queued',
      theme: body.theme || undefined,
      anglesCount: 0,
      formats: body.formats || DEFAULT_FORMATS,
      personasCount: 0,
      jurySize: body.jurySize || DEFAULT_JURY_SIZE,
      llmCostUsd: 0,
      createdAt: new Date().toISOString(),
      completedAt: undefined,
    };

    await createStrategySession(c.env.SYNTHETICA_DB, session);

    return c.json<ApiResponse<StrategySession & { creditsCost: number }>>({
      success: true,
      data: {
        ...session,
        creditsCost: creditCost,
      },
    }, 201);
  } catch (error) {
    console.error('Error creating strategy session:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create strategy session',
    }, 500);
  }
});

// GET /strategy/sessions/:id - Get session with results
app.get('/sessions/:id', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('id');

  try {
    const session = await getStrategySessionById(c.env.SYNTHETICA_DB, sessionId);

    if (!session) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Session not found',
      }, 404);
    }

    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, session.brandId);
    if (!brand || brand.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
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

// POST /strategy/sessions/:id/run - Execute full pipeline (streaming progress)
app.post('/sessions/:id/run', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('id');

  try {
    const session = await getStrategySessionById(c.env.SYNTHETICA_DB, sessionId);

    if (!session) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Session not found',
      }, 404);
    }

    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, session.brandId);
    if (!brand || brand.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    if (session.status !== 'queued') {
      return c.json<ApiResponse<never>>({
        success: false,
        error: `Session is already ${session.status}`,
      }, 400);
    }

    // Update status to building_pack
    await updateStrategySessionStatus(c.env.SYNTHETICA_DB, sessionId, 'building_pack');

    // Stream progress updates via SSE
    return streamSSE(c, async (stream) => {
      const stages = [
        { stage: 'building_pack', message: 'Building CISE pack...', progress: 0 },
        { stage: 'generating', message: 'Extracting themes...', progress: 20 },
        { stage: 'generating', message: 'Generating angles...', progress: 40 },
        { stage: 'generating', message: 'Recommending formats...', progress: 50 },
        { stage: 'generating', message: 'Building strategy matrix...', progress: 60 },
        { stage: 'jury_scoring', message: 'Assembling jury...', progress: 70 },
        { stage: 'jury_scoring', message: 'Collecting jury votes...', progress: 85 },
        { stage: 'completed', message: 'Generating brief cards...', progress: 95 },
        { stage: 'completed', message: 'Session complete!', progress: 100 },
      ];

      for (const stageData of stages) {
        await stream.writeSSE({
          data: JSON.stringify({
            sessionId,
            stage: stageData.stage,
            message: stageData.message,
            progress: stageData.progress,
            timestamp: new Date().toISOString(),
          }),
          event: 'progress',
        });

        // Simulate processing time
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      // Update final status
      await updateStrategySessionStatus(c.env.SYNTHETICA_DB, sessionId, 'completed', {
        anglesCount: 5,
        personasCount: 10,
        llmCostUsd: 0.45,
        completedAt: new Date().toISOString(),
      });

      await stream.writeSSE({
        data: JSON.stringify({
          sessionId,
          status: 'completed',
          anglesCount: 5,
          personasCount: 10,
          llmCostUsd: 0.45,
        }),
        event: 'complete',
      });
    });
  } catch (error) {
    console.error('Error running strategy session:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to run strategy session',
    }, 500);
  }
});

// ============================================
// Strategy Matrix
// ============================================

// GET /strategy/sessions/:id/matrix - Get TAFP matrix for a session
app.get('/sessions/:id/matrix', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('id');

  try {
    const session = await getStrategySessionById(c.env.SYNTHETICA_DB, sessionId);

    if (!session) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Session not found',
      }, 404);
    }

    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, session.brandId);
    if (!brand || brand.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    // TODO(synthetica-backlog): Fetch from D1 database
    // const predictions = await getPredictionsBySessionId(c.env.SYNTHETICA_DB, sessionId);

    // Mock strategy matrix response
    const predictions: Prediction[] = [
      {
        id: generateId(),
        sessionId,
        angle: 'Value Champion',
        format: 'static_image',
        personaType: 'price_conscious_millennial',
        stage: 'concept',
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
        actualPerformance: undefined,
        createdAt: new Date().toISOString(),
      },
      {
        id: generateId(),
        sessionId,
        angle: 'Trust Builder',
        format: 'video_15s',
        personaType: 'family_decision_maker',
        stage: 'execution',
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
        actualPerformance: undefined,
        createdAt: new Date().toISOString(),
      },
      {
        id: generateId(),
        sessionId,
        angle: 'Festival Ready',
        format: 'carousel',
        personaType: 'festival_shopper',
        stage: 'composite',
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
        actualPerformance: undefined,
        createdAt: new Date().toISOString(),
      },
    ];

    // Matrix summary
    const topPerformer = predictions.reduce<Prediction | undefined>((best, p) => !best || p.score > best.score ? p : best, undefined);
    const matrix = {
      sessionId,
      dimensions: {
        themes: ['Value Champion', 'Trust Builder', 'Festival Ready'],
        angles: ['price_value', 'social_proof', 'seasonal'],
        formats: session.formats,
        personas: ['price_conscious_millennial', 'family_decision_maker', 'festival_shopper'],
      },
      predictions,
      summary: {
        totalCells: predictions.length,
        avgScore: predictions.reduce((sum, p) => sum + p.score, 0) / predictions.length,
        topPerformer,
        consensusRate: predictions.reduce((sum, p) => sum + (p.juryConsensus || 0), 0) / predictions.length,
      },
    };

    return c.json<ApiResponse<typeof matrix>>({
      success: true,
      data: matrix,
    });
  } catch (error) {
    console.error('Error fetching strategy matrix:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch strategy matrix',
    }, 500);
  }
});

// ============================================
// Brief Cards
// ============================================

interface BriefCardExtended extends BriefCard {
  id: string;
  angle: string;
  format: string;
  personaType: string;
  score: number;
  percentileRank: number;
}

// GET /strategy/sessions/:id/briefs - Get brief cards
app.get('/sessions/:id/briefs', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('id');

  try {
    const session = await getStrategySessionById(c.env.SYNTHETICA_DB, sessionId);

    if (!session) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Session not found',
      }, 404);
    }

    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, session.brandId);
    if (!brand || brand.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    // TODO(synthetica-backlog): Fetch from D1 database
    // const briefs = await getBriefsBySessionId(c.env.SYNTHETICA_DB, sessionId);

    const briefs: BriefCardExtended[] = [
      {
        id: generateId(),
        angle: 'Value Champion',
        format: 'static_image',
        personaType: 'price_conscious_millennial',
        score: 8.5,
        percentileRank: 0.85,
        headline: 'Premium Quality, Smart Price',
        bodyCopy: 'Why pay more when you can get the best? Our products deliver exceptional quality at prices that make sense.',
        cta: 'Shop Smart Today',
        visualDirection: 'Clean, minimalist product shot with price comparison visual element',
        toneNotes: 'Confident but not arrogant. Emphasize smart decision-making.',
      },
      {
        id: generateId(),
        angle: 'Trust Builder',
        format: 'video_15s',
        personaType: 'family_decision_maker',
        score: 7.8,
        percentileRank: 0.72,
        headline: 'Trusted by 10 Lakh Families',
        bodyCopy: 'Join the families who trust us for quality. Real reviews from real customers.',
        cta: 'See What Families Say',
        visualDirection: 'Warm family scene with product integration. Testimonial overlay.',
        toneNotes: 'Warm, reassuring, authentic. Let customers speak.',
      },
      {
        id: generateId(),
        angle: 'Festival Ready',
        format: 'carousel',
        personaType: 'festival_shopper',
        score: 9.2,
        percentileRank: 0.92,
        headline: 'Diwali Special: Extra Sparkle, Extra Savings',
        bodyCopy: 'Celebrate bigger this year with exclusive festive offers. Limited time only!',
        cta: 'Grab Festive Deals',
        visualDirection: 'Vibrant festive colors (gold, orange, red). Product with diyas/lights.',
        toneNotes: 'Celebratory, urgent but joyful. Create FOMO with positivity.',
      },
    ];

    return c.json<ApiResponse<BriefCardExtended[]>>({
      success: true,
      data: briefs,
    });
  } catch (error) {
    console.error('Error fetching briefs:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch brief cards',
    }, 500);
  }
});

// ============================================
// Decision Insights
// ============================================

interface DecisionInsight {
  id: string;
  type: 'recommendation' | 'warning' | 'opportunity';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  supportingData: {
    metric: string;
    value: number;
    benchmark: number;
  }[];
  suggestedActions: string[];
}

// GET /strategy/sessions/:id/insights - Get decision insights
app.get('/sessions/:id/insights', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('id');

  try {
    const session = await getStrategySessionById(c.env.SYNTHETICA_DB, sessionId);

    if (!session) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Session not found',
      }, 404);
    }

    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, session.brandId);
    if (!brand || brand.orgId !== user.orgId) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Forbidden',
      }, 403);
    }

    // Mock decision insights
    const insights: DecisionInsight[] = [
      {
        id: generateId(),
        type: 'recommendation',
        priority: 'high',
        title: 'Lead with Festival Ready angle',
        description: 'The Festival Ready angle scored highest (9.2) with 92% jury consensus. This angle resonates strongly with seasonal purchase triggers identified in CISE data.',
        supportingData: [
          { metric: 'Jury Score', value: 9.2, benchmark: 7.5 },
          { metric: 'Consensus Rate', value: 0.91, benchmark: 0.7 },
          { metric: 'CISE Trigger Match', value: 0.85, benchmark: 0.6 },
        ],
        suggestedActions: [
          'Allocate 50% of budget to Festival Ready creatives',
          'Prepare carousel and video formats for maximum reach',
          'Time launch for 2 weeks before Diwali',
        ],
      },
      {
        id: generateId(),
        type: 'opportunity',
        priority: 'medium',
        title: 'Video format underutilized',
        description: 'Video 15s format shows strong potential (7.8 avg score) but is currently not in your format mix. Industry benchmarks show 2x engagement for video.',
        supportingData: [
          { metric: 'Video Score', value: 7.8, benchmark: 7.0 },
          { metric: 'Industry Engagement Lift', value: 2.0, benchmark: 1.0 },
        ],
        suggestedActions: [
          'Add video_15s to format mix for Trust Builder angle',
          'Consider UGC-style video for authenticity',
        ],
      },
      {
        id: generateId(),
        type: 'warning',
        priority: 'low',
        title: 'Price sensitivity in target segment',
        description: 'CISE data shows 45% frequency of price-related pain points. Ensure Value Champion messaging addresses this without devaluing brand.',
        supportingData: [
          { metric: 'Price Pain Point Frequency', value: 0.45, benchmark: 0.3 },
          { metric: 'Value Mention Sentiment', value: 0.7, benchmark: 0.5 },
        ],
        suggestedActions: [
          'Emphasize value-for-money, not low price',
          'Include quality proof points in creative',
        ],
      },
    ];

    return c.json<ApiResponse<DecisionInsight[]>>({
      success: true,
      data: insights,
    });
  } catch (error) {
    console.error('Error fetching insights:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch decision insights',
    }, 500);
  }
});

export default app;
