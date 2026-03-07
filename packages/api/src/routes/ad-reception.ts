// @ts-nocheck
import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse } from '@synthetica/shared';
import {
  createFormatPreferenceTracker,
  type FormatPreference,
  type RankedFormat,
} from '../services/ad-reception/format-tracker.js';
import {
  createCulturalCalendar,
  type CulturalRelevance,
  type SeasonalBoost,
} from '../services/ad-reception/cultural-calendar.js';

const app = new Hono<HonoEnv>();

// GET /api/v1/ad-reception/formats/:category/:geo — get format preferences
app.get('/formats/:category/:geo', async (c) => {
  const category = c.req.param('category');
  const geo = c.req.param('geo');
  const ageGroup = c.req.query('ageGroup');

  if (!category || !geo) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'category and geo are required path parameters',
    }, 400);
  }

  try {
    const tracker = createFormatPreferenceTracker(c.env.NEON_URL);
    const preferences = await tracker.getPreferences(category, geo, ageGroup);

    return c.json<ApiResponse<FormatPreference[]>>({
      success: true,
      data: preferences,
    });
  } catch (error) {
    console.error('Error fetching format preferences:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch format preferences',
    }, 500);
  }
});

// GET /api/v1/ad-reception/optimal/:category — get optimal format mix
app.get('/optimal/:category', async (c) => {
  const category = c.req.param('category');
  const geo = c.req.query('geo');
  const ageGroup = c.req.query('ageGroup');
  const gender = c.req.query('gender');

  if (!category) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'category is required',
    }, 400);
  }

  if (!geo) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'geo query parameter is required',
    }, 400);
  }

  try {
    const tracker = createFormatPreferenceTracker(c.env.NEON_URL);
    const optimalFormats = await tracker.getOptimalFormats(category, {
      geo,
      ageGroup: ageGroup ?? undefined,
      gender: gender ?? undefined,
    });

    return c.json<ApiResponse<RankedFormat[]>>({
      success: true,
      data: optimalFormats,
    });
  } catch (error) {
    console.error('Error fetching optimal formats:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch optimal formats',
    }, 500);
  }
});

// POST /api/v1/ad-reception/track — track engagement (optional endpoint)
app.post('/track', async (c) => {
  let body: { format: string; platform: string; engagement: Record<string, number> };

  try {
    body = await c.req.json();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.format || !body.platform || !body.engagement) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'format, platform, and engagement are required',
    }, 400);
  }

  try {
    const tracker = createFormatPreferenceTracker(c.env.NEON_URL);
    await tracker.trackEngagement(body.format, body.platform, body.engagement);

    return c.json<ApiResponse<{ tracked: boolean }>>({
      success: true,
      data: { tracked: true },
    });
  } catch (error) {
    console.error('Error tracking engagement:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to track engagement',
    }, 500);
  }
});

// GET /api/v1/ad-reception/cultural/:region — get cultural calendar
app.get('/cultural/:region', async (c) => {
  const region = c.req.param('region');
  const dateParam = c.req.query('date');

  if (!region) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'region is required',
    }, 400);
  }

  try {
    const calendar = createCulturalCalendar(c.env.NEON_URL);

    if (dateParam) {
      // Get cultural relevance for specific date
      const relevance = await calendar.getCulturalRelevance(region, dateParam);
      return c.json<ApiResponse<CulturalRelevance>>({
        success: true,
        data: relevance,
      });
    } else {
      // Get all cultural events for region
      const events = await calendar.getAllCulturalEvents(region);
      return c.json<ApiResponse<typeof events>>({
        success: true,
        data: events,
      });
    }
  } catch (error) {
    console.error('Error fetching cultural data:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch cultural data',
    }, 500);
  }
});

// GET /api/v1/ad-reception/cultural/:region/boost — get seasonal boost for a category
app.get('/cultural/:region/boost', async (c) => {
  const region = c.req.param('region');
  const category = c.req.query('category');
  const dateParam = c.req.query('date');

  if (!region || !category) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'region and category are required',
    }, 400);
  }

  const date = dateParam ? new Date(dateParam) : new Date();

  try {
    const calendar = createCulturalCalendar(c.env.NEON_URL);
    const boost = await calendar.getSeasonalBoost(category, region, date);

    return c.json<ApiResponse<SeasonalBoost>>({
      success: true,
      data: boost,
    });
  } catch (error) {
    console.error('Error fetching seasonal boost:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch seasonal boost',
    }, 500);
  }
});

export default app;
