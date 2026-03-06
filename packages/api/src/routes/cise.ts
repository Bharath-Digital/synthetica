import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse, CISEPack, BuildCISEPackInput } from '@synthetica/shared';
import { generateId } from '@synthetica/shared';

const app = new Hono<HonoEnv>();

// POST /api/v1/cise/build - Build a CISE pack for a category
app.post('/build', async (c) => {
  const user = c.get('user');

  let body: BuildCISEPackInput;
  try {
    body = await c.req.json<BuildCISEPackInput>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.category || typeof body.category !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Category is required',
    }, 400);
  }

  if (!body.geo || typeof body.geo !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Geo is required',
    }, 400);
  }

  // Mock CISE pack response
  const pack: CISEPack = {
    id: generateId(),
    category: body.category,
    geo: body.geo,
    packData: {
      painPoints: [
        {
          text: 'High prices compared to alternatives',
          frequency: 45,
          sentiment: -0.6,
          sources: ['amazon_reviews', 'reddit'],
        },
        {
          text: 'Delivery delays during peak seasons',
          frequency: 32,
          sentiment: -0.5,
          sources: ['twitter', 'trustpilot'],
        },
        {
          text: 'Lack of local language support',
          frequency: 28,
          sentiment: -0.4,
          sources: ['playstore', 'forums'],
        },
      ],
      desires: [
        {
          text: 'Quick and reliable delivery',
          frequency: 67,
          sentiment: 0.8,
          sources: ['surveys', 'reviews'],
        },
        {
          text: 'Value for money with good quality',
          frequency: 58,
          sentiment: 0.7,
          sources: ['reddit', 'quora'],
        },
      ],
      objections: [
        {
          text: 'Not sure if quality matches the price',
          frequency: 38,
          sentiment: -0.3,
          sources: ['reviews', 'social'],
        },
        {
          text: 'Prefer to see product in person before buying',
          frequency: 25,
          sentiment: -0.2,
          sources: ['surveys'],
        },
      ],
      triggers: [
        {
          text: 'Festival season offers',
          frequency: 55,
          sentiment: 0.6,
          sources: ['social', 'search_trends'],
        },
        {
          text: 'Recommendations from family/friends',
          frequency: 48,
          sentiment: 0.7,
          sources: ['surveys'],
        },
      ],
      languagePatterns: [
        {
          pattern: 'paisa vasool',
          examples: ['Completely paisa vasool product!', 'Is it paisa vasool?'],
          context: 'Value assessment',
        },
        {
          pattern: 'accha hai',
          examples: ['Product accha hai, recommend karunga', 'Quality accha hai'],
          context: 'General approval',
        },
      ],
      competitors: [
        {
          name: 'Competitor A',
          sentiment: 0.3,
          mentions: 120,
          strengths: ['Brand trust', 'Wide availability'],
          weaknesses: ['Higher pricing', 'Slow innovation'],
        },
        {
          name: 'Competitor B',
          sentiment: 0.5,
          mentions: 85,
          strengths: ['Modern design', 'Good customer service'],
          weaknesses: ['Limited distribution', 'New entrant'],
        },
      ],
    },
    sourcesCount: 1250,
    builtAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days
  };

  return c.json<ApiResponse<CISEPack>>({
    success: true,
    data: pack,
  }, 201);
});

// GET /api/v1/cise/:packId/report - Get CISE pack report
app.get('/:packId/report', async (c) => {
  const packId = c.req.param('packId');

  // Mock report response
  const report = {
    packId,
    generatedAt: new Date().toISOString(),
    summary: {
      totalSources: 1250,
      painPointsIdentified: 15,
      desiresIdentified: 12,
      objectionsIdentified: 8,
      triggersIdentified: 10,
      competitorsAnalyzed: 5,
    },
    keyInsights: [
      'Price sensitivity is the dominant factor in purchase decisions',
      'Trust and reliability are valued over flashy features',
      'Word of mouth remains the strongest influence channel',
      'Festival seasons drive 40% of annual purchases',
    ],
    recommendedAngles: [
      {
        angle: 'Value Champion',
        description: 'Position as the best value-for-money option',
        confidence: 0.85,
      },
      {
        angle: 'Trust Builder',
        description: 'Emphasize reliability and customer testimonials',
        confidence: 0.78,
      },
      {
        angle: 'Festival Ready',
        description: 'Capitalize on seasonal purchase triggers',
        confidence: 0.72,
      },
    ],
  };

  return c.json<ApiResponse<typeof report>>({
    success: true,
    data: report,
  });
});

export default app;
