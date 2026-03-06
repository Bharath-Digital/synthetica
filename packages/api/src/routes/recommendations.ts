import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse } from '@synthetica/shared';
import { generateId } from '@synthetica/shared';
import { getBrandById } from '../db/d1.js';
import {
  RecommendationEngine,
  type RecommendationSet,
  type Recommendation,
  type Anomaly,
  type ActiveCampaign,
  type MetricsWindow,
} from '../services/recommendation/index.js';

const app = new Hono<HonoEnv>();

// ============================================
// Helper Functions
// ============================================

/**
 * Generates mock active campaigns for a brand
 * In production, this would fetch from Meta/Google APIs
 */
function generateMockCampaigns(brandId: string): ActiveCampaign[] {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  return [
    {
      id: generateId(),
      brandId,
      name: 'Awareness - Value Champion',
      status: 'active',
      dailyBudget: 5000,
      totalBudget: 150000,
      startDate: new Date(now - 14 * dayMs).toISOString(),
      endDate: new Date(now + 16 * dayMs).toISOString(),
      targetAudience: 'Price-conscious millennials in metro cities',
      targetGeos: ['Maharashtra', 'Karnataka', 'Delhi NCR'],
      objective: 'awareness',
      creatives: [
        {
          id: `cr_${generateId()}`,
          campaignId: '',
          name: 'Value Champion - Static',
          format: 'static_image',
          primaryText: 'Premium quality at smart prices. Why pay more?',
          headline: 'Shop Smart, Live Better',
          cta: 'Shop Now',
          assetUrl: 'https://assets.synthetica.ai/creative-001.jpg',
          launchDate: new Date(now - 14 * dayMs).toISOString(),
          totalImpressions: 850000,
          ctr: 0.012,
          engagementRate: 0.045,
        },
        {
          id: `cr_${generateId()}`,
          campaignId: '',
          name: 'Value Champion - Video',
          format: 'video_15s',
          primaryText: 'See why 10 lakh families trust us for quality.',
          headline: 'Trusted Quality, Smart Pricing',
          cta: 'Learn More',
          assetUrl: 'https://assets.synthetica.ai/creative-002.mp4',
          launchDate: new Date(now - 14 * dayMs).toISOString(),
          totalImpressions: 620000,
          ctr: 0.018,
          engagementRate: 0.062,
        },
      ],
      metricsHistory: Array.from({ length: 14 }, (_, i) => ({
        campaignId: '',
        timestamp: new Date(now - (13 - i) * dayMs).toISOString(),
        impressions: 95000 + Math.random() * 20000,
        clicks: 1100 + Math.random() * 400,
        ctr: 0.011 + Math.random() * 0.003 - (i > 10 ? 0.003 : 0),
        conversions: 45 + Math.floor(Math.random() * 20),
        cpa: 85 + Math.random() * 30,
        spend: 5000,
        roas: 3.2 - (i > 10 ? 0.4 : 0) + Math.random() * 0.5,
        frequency: 1.5 + (i * 0.15),
        engagements: 4200 + Math.random() * 1000,
        cpm: 52 + Math.random() * 8,
      })),
      currentMetrics: {
        campaignId: '',
        timestamp: new Date().toISOString(),
        impressions: 105000,
        clicks: 1050,
        ctr: 0.010,
        conversions: 42,
        cpa: 119,
        spend: 5000,
        roas: 2.8,
        frequency: 3.6,
        engagements: 3800,
        cpm: 47.6,
      },
    },
    {
      id: generateId(),
      brandId,
      name: 'Retargeting - Cart Abandoners',
      status: 'active',
      dailyBudget: 2000,
      totalBudget: 60000,
      startDate: new Date(now - 10 * dayMs).toISOString(),
      endDate: new Date(now + 20 * dayMs).toISOString(),
      targetAudience: 'Cart abandoners in last 7 days',
      targetGeos: ['Maharashtra', 'Karnataka', 'Tamil Nadu'],
      objective: 'conversion',
      creatives: [
        {
          id: `cr_${generateId()}`,
          campaignId: '',
          name: 'Cart Reminder - Carousel',
          format: 'carousel',
          primaryText: 'Your items are waiting! Complete your purchase now.',
          headline: 'Still Thinking?',
          cta: 'Complete Purchase',
          assetUrl: 'https://assets.synthetica.ai/creative-003.jpg',
          launchDate: new Date(now - 10 * dayMs).toISOString(),
          totalImpressions: 180000,
          ctr: 0.032,
          engagementRate: 0.078,
        },
      ],
      metricsHistory: Array.from({ length: 10 }, (_, i) => ({
        campaignId: '',
        timestamp: new Date(now - (9 - i) * dayMs).toISOString(),
        impressions: 18000 + Math.random() * 3000,
        clicks: 580 + Math.random() * 100,
        ctr: 0.031 + Math.random() * 0.004,
        conversions: 28 + Math.floor(Math.random() * 10),
        cpa: 65 + Math.random() * 15,
        spend: 2000,
        roas: 5.8 + Math.random() * 0.8,
        frequency: 2.2 + (i * 0.1),
        engagements: 1400 + Math.random() * 300,
        cpm: 110 + Math.random() * 15,
      })),
      currentMetrics: {
        campaignId: '',
        timestamp: new Date().toISOString(),
        impressions: 19500,
        clicks: 624,
        ctr: 0.032,
        conversions: 31,
        cpa: 64.5,
        spend: 2000,
        roas: 6.2,
        frequency: 3.2,
        engagements: 1520,
        cpm: 102.6,
      },
    },
    {
      id: generateId(),
      brandId,
      name: 'Festival Ready - Diwali',
      status: 'active',
      dailyBudget: 8000,
      totalBudget: 240000,
      startDate: new Date(now - 7 * dayMs).toISOString(),
      endDate: new Date(now + 7 * dayMs).toISOString(),
      targetAudience: 'Festival shoppers, gift buyers',
      targetGeos: ['All India'],
      objective: 'conversion',
      creatives: [
        {
          id: `cr_${generateId()}`,
          campaignId: '',
          name: 'Diwali Special - Reel',
          format: 'reel',
          primaryText: 'Diwali Special! Extra sparkle, extra savings. Limited time only!',
          headline: 'Celebrate Bigger This Year',
          cta: 'Grab Festive Deals',
          assetUrl: 'https://assets.synthetica.ai/creative-004.mp4',
          launchDate: new Date(now - 7 * dayMs).toISOString(),
          totalImpressions: 1200000,
          ctr: 0.024,
          engagementRate: 0.095,
        },
      ],
      metricsHistory: Array.from({ length: 7 }, (_, i) => ({
        campaignId: '',
        timestamp: new Date(now - (6 - i) * dayMs).toISOString(),
        impressions: 170000 + Math.random() * 30000,
        clicks: 4100 + Math.random() * 800,
        ctr: 0.023 + Math.random() * 0.003,
        conversions: 82 + Math.floor(Math.random() * 20),
        cpa: 88 + Math.random() * 20,
        spend: 8000,
        roas: 4.5 + Math.random() * 0.6,
        frequency: 1.8 + (i * 0.2),
        engagements: 16000 + Math.random() * 3000,
        cpm: 44 + Math.random() * 6,
      })),
      currentMetrics: {
        campaignId: '',
        timestamp: new Date().toISOString(),
        impressions: 185000,
        clicks: 4440,
        ctr: 0.024,
        conversions: 95,
        cpa: 84.2,
        spend: 8000,
        roas: 4.8,
        frequency: 2.8,
        engagements: 17600,
        cpm: 43.2,
      },
    },
  ];
}

// ============================================
// Routes
// ============================================

// GET /api/v1/recommendations/:brandId - Get active recommendations for a brand
app.get('/:brandId', async (c) => {
  const user = c.get('user');
  const brandId = c.req.param('brandId');

  try {
    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, brandId);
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

    // Generate mock campaigns and analyze
    const campaigns = generateMockCampaigns(brandId);
    const engine = new RecommendationEngine();

    const window: MetricsWindow = {
      start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      end: new Date().toISOString(),
      granularityHours: 24,
    };

    const result = await engine.analyzeActiveCampaigns(campaigns, window);

    return c.json<ApiResponse<RecommendationSet>>({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error fetching recommendations:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch recommendations',
    }, 500);
  }
});

// POST /api/v1/recommendations/analyze - Trigger analysis for a brand
app.post('/analyze', async (c) => {
  const user = c.get('user');

  let body: {
    brandId: string;
    window?: {
      start: string;
      end: string;
      granularityHours?: number;
    };
  };

  try {
    body = await c.req.json();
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

    // Set analysis window
    const window: MetricsWindow = body.window ? {
      start: body.window.start,
      end: body.window.end,
      granularityHours: body.window.granularityHours ?? 24,
    } : {
      start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      end: new Date().toISOString(),
      granularityHours: 24,
    };

    // Generate mock campaigns and analyze
    const campaigns = generateMockCampaigns(body.brandId);
    const engine = new RecommendationEngine();

    const result = await engine.analyzeActiveCampaigns(campaigns, window);

    return c.json<ApiResponse<RecommendationSet>>({
      success: true,
      data: result,
    }, 201);
  } catch (error) {
    console.error('Error analyzing campaigns:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to analyze campaigns',
    }, 500);
  }
});

// GET /api/v1/recommendations/anomalies - List detected anomalies
app.get('/anomalies', async (c) => {
  const user = c.get('user');
  const brandId = c.req.query('brandId');
  const severity = c.req.query('severity'); // 'critical' | 'warning' | 'info'
  const type = c.req.query('type'); // 'ctr_drop' | 'cpa_spike' | etc.

  if (!brandId) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'brandId query parameter is required',
    }, 400);
  }

  try {
    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, brandId);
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

    // Generate mock campaigns and detect anomalies
    const campaigns = generateMockCampaigns(brandId);
    const engine = new RecommendationEngine();

    let anomalies: Anomaly[] = [];
    for (const campaign of campaigns) {
      const campaignAnomalies = engine.detectAnomalies(campaign.metricsHistory);
      anomalies.push(...campaignAnomalies);
    }

    // Apply filters
    if (severity) {
      anomalies = anomalies.filter(a => a.severity === severity);
    }
    if (type) {
      anomalies = anomalies.filter(a => a.type === type);
    }

    return c.json<ApiResponse<{ anomalies: Anomaly[]; total: number }>>({
      success: true,
      data: {
        anomalies,
        total: anomalies.length,
      },
    });
  } catch (error) {
    console.error('Error fetching anomalies:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch anomalies',
    }, 500);
  }
});

// POST /api/v1/recommendations/dismiss/:id - Dismiss a recommendation
app.post('/dismiss/:id', async (c) => {
  const user = c.get('user');
  const recommendationId = c.req.param('id');

  let body: { reason?: string };
  try {
    body = await c.req.json();
  } catch {
    body = {};
  }

  // In a real implementation, this would:
  // 1. Verify the recommendation belongs to a brand owned by the user
  // 2. Update the recommendation status in the database
  // 3. Track the dismissal reason for learning

  const dismissedRecommendation: Partial<Recommendation> = {
    id: recommendationId,
    status: 'dismissed',
  };

  return c.json<ApiResponse<{ dismissed: boolean; recommendationId: string; reason?: string }>>({
    success: true,
    data: {
      dismissed: true,
      recommendationId,
      reason: body.reason,
    },
  });
});

// GET /api/v1/recommendations/:brandId/fatigue - Get creative fatigue analysis
app.get('/:brandId/fatigue', async (c) => {
  const user = c.get('user');
  const brandId = c.req.param('brandId');

  try {
    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, brandId);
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

    // Generate mock campaigns and analyze fatigue
    const campaigns = generateMockCampaigns(brandId);
    const engine = new RecommendationEngine();

    const window: MetricsWindow = {
      start: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
      end: new Date().toISOString(),
      granularityHours: 24,
    };

    const result = await engine.analyzeActiveCampaigns(campaigns, window);

    return c.json<ApiResponse<{
      fatigueAnalyses: typeof result.fatigueAnalyses;
      refreshBriefs: typeof result.refreshBriefs;
      summary: {
        totalCreatives: number;
        creativesNearingFatigue: number;
        creativesRequiringRefresh: number;
      };
    }>>({
      success: true,
      data: {
        fatigueAnalyses: result.fatigueAnalyses,
        refreshBriefs: result.refreshBriefs,
        summary: {
          totalCreatives: result.fatigueAnalyses.length,
          creativesNearingFatigue: result.fatigueAnalyses.filter(f => f.daysUntilFatigue <= 7).length,
          creativesRequiringRefresh: result.fatigueAnalyses.filter(
            f => f.recommendedAction === 'refresh_now' || f.recommendedAction === 'schedule_refresh'
          ).length,
        },
      },
    });
  } catch (error) {
    console.error('Error fetching fatigue analysis:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch fatigue analysis',
    }, 500);
  }
});

// GET /api/v1/recommendations/:brandId/budget - Get budget reallocation suggestions
app.get('/:brandId/budget', async (c) => {
  const user = c.get('user');
  const brandId = c.req.param('brandId');

  try {
    // Verify brand ownership
    const brand = await getBrandById(c.env.SYNTHETICA_DB, brandId);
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

    // Generate mock campaigns and get budget plan
    const campaigns = generateMockCampaigns(brandId);
    const engine = new RecommendationEngine();

    const budgetPlan = engine.suggestBudgetReallocation(campaigns);

    return c.json<ApiResponse<typeof budgetPlan>>({
      success: true,
      data: budgetPlan,
    });
  } catch (error) {
    console.error('Error fetching budget suggestions:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch budget suggestions',
    }, 500);
  }
});

export default app;
