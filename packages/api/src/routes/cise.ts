import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type {
  ApiResponse,
  PaginatedResponse,
  CISEPack,
  CISESource,
  CISEExtraction,
  BuildCISEPackInput,
} from '@synthetica/shared';
import { generateId, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@synthetica/shared';

const app = new Hono<HonoEnv>();

// ============================================
// Scraping
// ============================================

interface ScrapeInput {
  category: string;
  geo: string;
  platforms?: string[];
  forceRefresh?: boolean;
}

interface ScrapeResult {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  category: string;
  geo: string;
  platforms: string[];
  estimatedTime: number;
  createdAt: string;
}

// POST /cise/scrape - Trigger scraping for category+geo
app.post('/scrape', async (c) => {
  const user = c.get('user');

  let body: ScrapeInput;
  try {
    body = await c.req.json<ScrapeInput>();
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

  try {
    const defaultPlatforms = ['amazon', 'flipkart', 'reddit', 'youtube'];
    const platforms = body.platforms && Array.isArray(body.platforms)
      ? body.platforms
      : defaultPlatforms;

    const result: ScrapeResult = {
      jobId: generateId(),
      status: 'queued',
      category: body.category,
      geo: body.geo,
      platforms,
      estimatedTime: platforms.length * 30, // ~30 seconds per platform
      createdAt: new Date().toISOString(),
    };

    // TODO(synthetica-backlog): Dispatch to actual scrapers via queue
    // await dispatchScrapeJob(c.env, result);

    return c.json<ApiResponse<ScrapeResult>>({
      success: true,
      data: result,
    }, 201);
  } catch (error) {
    console.error('Error triggering scrape:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to trigger scraping job',
    }, 500);
  }
});

// ============================================
// CISE Packs
// ============================================

// GET /cise/packs/:category/:geo - Get latest Focus Group Pack
app.get('/packs/:category/:geo', async (c) => {
  const user = c.get('user');
  const category = c.req.param('category');
  const geo = c.req.param('geo');

  try {
    // TODO(synthetica-backlog): Fetch from D1 database
    // const pack = await getCISEPackByCategoryGeo(c.env.SYNTHETICA_DB, category, geo);

    // Mock pack response for now
    const pack: CISEPack = {
      id: generateId(),
      category,
      geo,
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
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };

    return c.json<ApiResponse<CISEPack>>({
      success: true,
      data: pack,
    });
  } catch (error) {
    console.error('Error fetching CISE pack:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch CISE pack',
    }, 500);
  }
});

// POST /cise/packs/build - Trigger pack building from scraped sources
app.post('/packs/build', async (c) => {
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

  try {
    // TODO(synthetica-backlog): Use pack-builder service
    // const packBuilder = new PackBuilder(c.env);
    // const pack = await packBuilder.build(body.category, body.geo, body.forceRefresh);

    const buildJob = {
      jobId: generateId(),
      status: 'queued' as const,
      category: body.category,
      geo: body.geo,
      forceRefresh: body.forceRefresh ?? false,
      estimatedTime: 120, // ~2 minutes
      createdAt: new Date().toISOString(),
    };

    return c.json<ApiResponse<typeof buildJob>>({
      success: true,
      data: buildJob,
    }, 201);
  } catch (error) {
    console.error('Error building CISE pack:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to trigger pack building',
    }, 500);
  }
});

// ============================================
// Sources
// ============================================

// GET /cise/sources - List scraped sources (paginated, filterable)
app.get('/sources', async (c) => {
  const user = c.get('user');

  // Query parameters
  const page = Math.max(1, parseInt(c.req.query('page') || '1', 10));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(c.req.query('pageSize') || String(DEFAULT_PAGE_SIZE), 10))
  );
  const category = c.req.query('category');
  const platform = c.req.query('platform');
  const sourceType = c.req.query('sourceType');

  try {
    // TODO(synthetica-backlog): Fetch from D1 database with pagination
    // const { sources, total } = await getCISESources(c.env.SYNTHETICA_DB, {
    //   orgId: user.orgId,
    //   category,
    //   platform,
    //   sourceType,
    //   page,
    //   pageSize,
    // });

    // Mock sources response
    const mockSources: CISESource[] = [
      {
        id: generateId(),
        category: category || 'consumer_electronics',
        sourceType: 'review',
        platform: 'amazon',
        rawText: 'Great product, paisa vasool! Delivery was quick and packaging was good.',
        url: 'https://amazon.in/review/1234',
        scrapedAt: new Date().toISOString(),
        language: 'hinglish',
      },
      {
        id: generateId(),
        category: category || 'consumer_electronics',
        sourceType: 'forum',
        platform: 'reddit',
        rawText: 'Has anyone tried this brand? Looking for recommendations...',
        url: 'https://reddit.com/r/india/comments/abc123',
        scrapedAt: new Date().toISOString(),
        language: 'en',
      },
      {
        id: generateId(),
        category: category || 'consumer_electronics',
        sourceType: 'social',
        platform: 'youtube',
        rawText: 'Best unboxing video! Product quality is amazing but price could be better.',
        url: 'https://youtube.com/watch?v=xyz789',
        scrapedAt: new Date().toISOString(),
        language: 'en',
      },
    ];

    const total = 150; // Mock total
    const totalPages = Math.ceil(total / pageSize);

    return c.json<PaginatedResponse<CISESource>>({
      success: true,
      data: mockSources,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching CISE sources:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch sources',
    }, 500);
  }
});

// ============================================
// Extractions
// ============================================

// GET /cise/extractions/:sourceId - Get extractions for a source
app.get('/extractions/:sourceId', async (c) => {
  const user = c.get('user');
  const sourceId = c.req.param('sourceId');

  try {
    // TODO(synthetica-backlog): Fetch from D1 database
    // const extractions = await getCISEExtractionsBySourceId(c.env.SYNTHETICA_DB, sourceId);

    // Mock extractions response
    const mockExtractions: CISEExtraction[] = [
      {
        id: generateId(),
        sourceId,
        extractionType: 'pain_point',
        data: {
          text: 'Price could be better',
          sentiment: -0.3,
          keywords: ['price', 'expensive'],
        },
        modelUsed: 'gpt-4o-mini',
        confidence: 0.85,
        createdAt: new Date().toISOString(),
      },
      {
        id: generateId(),
        sourceId,
        extractionType: 'desire',
        data: {
          text: 'Quick delivery',
          sentiment: 0.8,
          keywords: ['delivery', 'fast', 'quick'],
        },
        modelUsed: 'gpt-4o-mini',
        confidence: 0.92,
        createdAt: new Date().toISOString(),
      },
      {
        id: generateId(),
        sourceId,
        extractionType: 'language_pattern',
        data: {
          pattern: 'paisa vasool',
          context: 'Value assessment',
          examples: ['paisa vasool product'],
        },
        modelUsed: 'gpt-4o-mini',
        confidence: 0.95,
        createdAt: new Date().toISOString(),
      },
    ];

    return c.json<ApiResponse<CISEExtraction[]>>({
      success: true,
      data: mockExtractions,
    });
  } catch (error) {
    console.error('Error fetching extractions:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch extractions',
    }, 500);
  }
});

export default app;
