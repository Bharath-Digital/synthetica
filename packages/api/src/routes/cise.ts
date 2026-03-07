import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type {
  ApiResponse,
  PaginatedResponse,
  CISESource,
  CISEExtraction,
} from '@synthetica/shared';
import { generateId, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@synthetica/shared';
import { CISEPackBuilderService, normalizeCISEScrapeSources } from '../services/cise/pack-builder.js';
import {
  getCISEPackById,
  getCISEPacksByOrgId,
  getLatestCISEPackByCategoryGeo,
  createCISEPack,
  listCISESources,
  getCISEExtractionsBySourceId,
  type CISEPackRecord,
  type CISEPackStatus,
} from '../db/d1.js';
import { CISEJobQueue, type CISEJob } from '../services/cise/job-queue.js';

const app = new Hono<HonoEnv>();

// ============================================
// Scraping - Trigger pack build
// ============================================

interface ScrapeRequestBody {
  brandId: string;
  brandName: string;
  sourceTypes?: string[];
}

// POST /api/v1/cise/scrape/:category/:geo - Trigger scraping + pack building
app.post('/scrape/:category/:geo', async (c) => {
  const user = c.get('user');
  const category = c.req.param('category');
  const geo = c.req.param('geo');

  if (!category || category.trim().length === 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Category parameter is required',
    }, 400);
  }

  if (!geo || geo.trim().length === 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Geo parameter is required',
    }, 400);
  }

  let body: ScrapeRequestBody;
  try {
    body = await c.req.json<ScrapeRequestBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.brandId || typeof body.brandId !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'brandId is required',
    }, 400);
  }

  if (!body.brandName || typeof body.brandName !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'brandName is required',
    }, 400);
  }

  try {
    const db = c.env.SYNTHETICA_DB;
    const packId = generateId();
    const now = new Date().toISOString();
    const sourceTypes = normalizeCISEScrapeSources(body.sourceTypes);

    // Create pack record in queued state
    const packRecord: CISEPackRecord = {
      id: packId,
      orgId: user.orgId,
      brandId: body.brandId,
      category,
      geo,
      status: 'queued',
      requestedSources: sourceTypes,
      sourceCounts: {},
      sourcesCount: 0,
      packData: {
        painPoints: [],
        desires: [],
        objections: [],
        triggers: [],
        languagePatterns: [],
        competitors: [],
      },
      builtAt: null,
      expiresAt: null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      error: null,
    };

    await createCISEPack(db, packRecord);

    // Trigger pack builder asynchronously via waitUntil
    const builder = new CISEPackBuilderService(db, {
      OPENAI_API_KEY: c.env.OPENAI_API_KEY,
      ANTHROPIC_API_KEY: c.env.ANTHROPIC_API_KEY,
      GOOGLE_API_KEY: c.env.GOOGLE_API_KEY,
      LLM_PROVIDER: c.env.LLM_PROVIDER,
      YOUTUBE_API_KEY: c.env.YOUTUBE_API_KEY,
      META_ACCESS_TOKEN: c.env.META_ACCESS_TOKEN,
      META_AD_LIBRARY_TOKEN: c.env.META_AD_LIBRARY_TOKEN,
      SYNTHETICA_ASSETS: c.env.SYNTHETICA_ASSETS,
    });

    // Use waitUntil to run the build in the background
    c.executionCtx.waitUntil(
      builder.build({
        packId,
        brandName: body.brandName,
        category,
        geo,
        sourceTypes,
      }).catch((err) => {
        console.error(`Pack build failed for ${packId}:`, err);
      })
    );

    return c.json<ApiResponse<{ packId: string; status: CISEPackStatus }>>({
      success: true,
      data: {
        packId,
        status: 'queued',
      },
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

// GET /api/v1/cise/packs - List all packs for org
app.get('/packs', async (c) => {
  const user = c.get('user');
  const page = Math.max(1, parseInt(c.req.query('page') || '1', 10));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(c.req.query('pageSize') || String(DEFAULT_PAGE_SIZE), 10))
  );
  const status = c.req.query('status') as CISEPackStatus | undefined;

  try {
    const db = c.env.SYNTHETICA_DB;
    const { packs, total } = await getCISEPacksByOrgId(db, user.orgId, {
      page,
      pageSize,
      status,
    });

    const totalPages = Math.ceil(total / pageSize);

    return c.json<PaginatedResponse<CISEPackRecord>>({
      success: true,
      data: packs,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching CISE packs:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch CISE packs',
    }, 500);
  }
});

// GET /api/v1/cise/packs/:id - Get pack by ID
app.get('/packs/:id', async (c) => {
  const packId = c.req.param('id');

  if (!packId || packId.trim().length === 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Pack ID is required',
    }, 400);
  }

  try {
    const db = c.env.SYNTHETICA_DB;
    const pack = await getCISEPackById(db, packId);

    if (!pack) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'CISE pack not found',
      }, 404);
    }

    return c.json<ApiResponse<CISEPackRecord>>({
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

// GET /api/v1/cise/packs/:category/:geo - Get latest pack by category/geo
app.get('/packs/:category/:geo', async (c) => {
  const user = c.get('user');
  const category = c.req.param('category');
  const geo = c.req.param('geo');

  try {
    const db = c.env.SYNTHETICA_DB;
    const pack = await getLatestCISEPackByCategoryGeo(db, user.orgId, category, geo);

    if (!pack) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'No CISE pack found for this category and geo',
      }, 404);
    }

    return c.json<ApiResponse<CISEPackRecord>>({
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

// ============================================
// Jobs
// ============================================

interface CreateJobBody {
  category: string;
  geo: string;
  platforms?: string[];
  webhookUrl?: string;
}

// POST /api/v1/cise/jobs - Create a scrape job
app.post('/jobs', async (c) => {
  const user = c.get('user');

  let body: CreateJobBody;
  try {
    body = await c.req.json<CreateJobBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!body.category || typeof body.category !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'category is required',
    }, 400);
  }

  if (!body.geo || typeof body.geo !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'geo is required',
    }, 400);
  }

  // Validate platforms if provided
  if (body.platforms !== undefined && !Array.isArray(body.platforms)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'platforms must be an array',
    }, 400);
  }

  // Validate webhookUrl if provided
  if (body.webhookUrl !== undefined && typeof body.webhookUrl !== 'string') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'webhookUrl must be a string',
    }, 400);
  }

  try {
    const db = c.env.SYNTHETICA_DB;
    const jobQueue = new CISEJobQueue(db);

    const job = await jobQueue.createJob({
      orgId: user.orgId,
      category: body.category,
      geo: body.geo,
      platforms: body.platforms,
      webhookUrl: body.webhookUrl,
    });

    return c.json<ApiResponse<CISEJob>>({
      success: true,
      data: job,
    }, 201);
  } catch (error) {
    console.error('Error creating job:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create job',
    }, 500);
  }
});

// GET /api/v1/cise/jobs/:id - Get job status
app.get('/jobs/:id', async (c) => {
  const user = c.get('user');
  const jobId = c.req.param('id');

  if (!jobId || jobId.trim().length === 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Job ID is required',
    }, 400);
  }

  try {
    const db = c.env.SYNTHETICA_DB;
    const jobQueue = new CISEJobQueue(db);
    const job = await jobQueue.getJob(jobId, user.orgId);

    if (!job) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'Job not found',
      }, 404);
    }

    return c.json<ApiResponse<CISEJob>>({
      success: true,
      data: job,
    });
  } catch (error) {
    console.error('Error fetching job:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch job',
    }, 500);
  }
});

// GET /api/v1/cise/jobs - List jobs
app.get('/jobs', async (c) => {
  const user = c.get('user');
  const status = c.req.query('status') as CISEJob['status'] | undefined;
  const category = c.req.query('category');
  const limit = Math.min(100, Math.max(1, parseInt(c.req.query('limit') || '20', 10)));
  const offset = Math.max(0, parseInt(c.req.query('offset') || '0', 10));

  try {
    const db = c.env.SYNTHETICA_DB;
    const jobQueue = new CISEJobQueue(db);
    const { jobs, total } = await jobQueue.listJobs({
      orgId: user.orgId,
      status,
      category,
      limit,
      offset,
    });

    return c.json<ApiResponse<{ jobs: CISEJob[]; total: number }>>({
      success: true,
      data: { jobs, total },
    });
  } catch (error) {
    console.error('Error listing jobs:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to list jobs',
    }, 500);
  }
});

// ============================================
// Sources
// ============================================

// GET /api/v1/cise/sources - List scraped sources (paginated, filterable)
app.get('/sources', async (c) => {
  const user = c.get('user');

  const page = Math.max(1, parseInt(c.req.query('page') || '1', 10));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(c.req.query('pageSize') || String(DEFAULT_PAGE_SIZE), 10))
  );
  const category = c.req.query('category');
  const platform = c.req.query('platform');
  const sourceType = c.req.query('sourceType') as CISESource['sourceType'] | undefined;

  try {
    const db = c.env.SYNTHETICA_DB;
    const { sources, total } = await listCISESources(db, {
      orgId: user.orgId,
      category,
      platform,
      sourceType,
      page,
      pageSize,
    });

    const totalPages = Math.ceil(total / pageSize);

    return c.json<PaginatedResponse<CISESource>>({
      success: true,
      data: sources,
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

// GET /api/v1/cise/extractions/:sourceId - Get extractions for a source
app.get('/extractions/:sourceId', async (c) => {
  const sourceId = c.req.param('sourceId');

  if (!sourceId || sourceId.trim().length === 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Source ID is required',
    }, 400);
  }

  try {
    const db = c.env.SYNTHETICA_DB;
    const extractions = await getCISEExtractionsBySourceId(db, sourceId);

    return c.json<ApiResponse<CISEExtraction[]>>({
      success: true,
      data: extractions,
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
