import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse, ShadowConnection, ShadowReport } from '@synthetica/shared';

const app = new Hono<HonoEnv>();

// POST /api/v1/shadow/connect - Connect Meta Ad Account
app.post('/connect', async (c) => {
  const user = c.get('user');

  let body: { brandId: string; accessToken: string; adAccountId: string };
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

  if (!body.accessToken || typeof body.accessToken !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Access token is required',
    }, 400);
  }

  if (!body.adAccountId || typeof body.adAccountId !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Ad account ID is required',
    }, 400);
  }

  // Mock connection response
  const connection: ShadowConnection = {
    brandId: body.brandId,
    adAccountId: body.adAccountId,
    accessToken: '***redacted***',
    connectedAt: new Date().toISOString(),
    lastSyncAt: null,
  };

  return c.json<ApiResponse<ShadowConnection>>({
    success: true,
    data: connection,
  }, 201);
});

// GET /api/v1/shadow/:brandId/report - Get Shadow Mode Report
app.get('/:brandId/report', async (c) => {
  const brandId = c.req.param('brandId');

  // Query parameters for date range
  const startDate = c.req.query('start') || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const endDate = c.req.query('end') || new Date().toISOString().split('T')[0];

  // Mock shadow report
  const report: ShadowReport = {
    brandId,
    dateRange: {
      start: startDate || '',
      end: endDate || '',
    },
    campaigns: [
      {
        id: 'camp_001',
        name: 'Diwali Sale - Awareness',
        status: 'active',
        spend: 125000,
        impressions: 2500000,
        clicks: 75000,
        conversions: 1250,
        ctr: 3.0,
        cpc: 1.67,
        roas: 4.2,
      },
      {
        id: 'camp_002',
        name: 'Retargeting - Cart Abandoners',
        status: 'active',
        spend: 45000,
        impressions: 450000,
        clicks: 22500,
        conversions: 890,
        ctr: 5.0,
        cpc: 2.0,
        roas: 6.8,
      },
      {
        id: 'camp_003',
        name: 'New Collection Launch',
        status: 'paused',
        spend: 78000,
        impressions: 1200000,
        clicks: 36000,
        conversions: 420,
        ctr: 3.0,
        cpc: 2.17,
        roas: 2.1,
      },
    ],
    insights: [
      {
        type: 'opportunity',
        title: 'Underperforming Creative Detected',
        description: 'Creative variant C in "New Collection Launch" has 40% lower CTR than average. Consider replacing.',
        impact: 'high',
        suggestedAction: 'A/B test new creative focusing on product benefits highlighted in CISE insights.',
      },
      {
        type: 'trend',
        title: 'Mobile Traffic Increasing',
        description: 'Mobile traffic share increased from 65% to 78% over the past 2 weeks.',
        impact: 'medium',
        suggestedAction: 'Optimize landing pages for mobile and consider mobile-first creative formats.',
      },
      {
        type: 'warning',
        title: 'Rising CPC in Metro Cities',
        description: 'CPC in Mumbai and Delhi has increased 25% due to competitive pressure.',
        impact: 'high',
        suggestedAction: 'Consider expanding to Tier 2 cities where ROAS is 2x higher.',
      },
      {
        type: 'opportunity',
        title: 'Untapped Audience Segment',
        description: 'Based on conversion data, 25-34 age group shows 35% higher conversion rate but receives only 15% of budget.',
        impact: 'high',
        suggestedAction: 'Reallocate 20% of budget to target 25-34 demographic.',
      },
    ],
    recommendations: [
      'Pause "New Collection Launch" campaign and reallocate budget to higher-performing campaigns',
      'Create new creatives using "Value Champion" angle from recent strategy session',
      'Expand geographic targeting to include Pune, Ahmedabad, and Jaipur',
      'Increase retargeting budget by 30% given strong ROAS performance',
      'Test video formats for awareness campaigns - industry benchmarks show 2x engagement',
    ],
  };

  return c.json<ApiResponse<ShadowReport>>({
    success: true,
    data: report,
  });
});

export default app;
