import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';
import type { ApiResponse, PaginatedResponse } from '@synthetica/shared';
import { generateId, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@synthetica/shared';

const app = new Hono<HonoEnv>();

type OrganicViralScanType = 'initial' | 'manual';
type OrganicViralScanStatus = 'queued' | 'running' | 'completed' | 'failed';
type OrganicViralSortBy = 'postedAt' | 'viralScore' | 'createdAt';
type OrganicViralSortOrder = 'asc' | 'desc';
type OrganicViralPostType = 'post' | 'reel' | 'video' | 'image' | 'carousel' | 'text';

interface CreatePageBody {
  pageUrl: string;
  pageName?: string;
  pageCategory?: string;
}

interface IngestPostsBody {
  urls: string[];
  pageId?: string;
}

interface OrganicViralPage {
  id: string;
  orgId: string;
  pageUrl: string;
  pageName?: string;
  pageCategory?: string;
  createdAt: string;
  updatedAt: string;
}

interface OrganicViralPost {
  id: string;
  orgId: string;
  pageId?: string;
  postUrl: string;
  postType: OrganicViralPostType;
  viralScore: number;
  contentSnippet?: string;
  postedAt: string;
  createdAt: string;
  metrics: {
    likes: number;
    comments: number;
    shares: number;
    views?: number;
  };
}

interface OrganicViralScanJob {
  id: string;
  orgId: string;
  scanType: OrganicViralScanType;
  status: OrganicViralScanStatus;
  pagesScanned: number;
  newPostsFound: number;
  viralPostsFound: number;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

interface OrganicViralPostsQuery {
  page: number;
  limit: number;
  sortBy: OrganicViralSortBy;
  sortOrder: OrganicViralSortOrder;
  postType?: OrganicViralPostType;
  pageId?: string;
  minViralScore?: number;
  dateFrom?: string;
  dateTo?: string;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function parsePositiveInteger(value: string | undefined, fallback: number): number | null {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
}

function parseDate(value: string | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return null;
  }

  return new Date(timestamp).toISOString();
}

function buildPlaceholderPost(orgId: string, postId: string, pageId?: string): OrganicViralPost {
  const now = new Date().toISOString();

  return {
    id: postId,
    orgId,
    pageId,
    postUrl: 'https://facebook.com/example/posts/placeholder',
    postType: 'post',
    viralScore: 0,
    contentSnippet: 'Placeholder Organic Viral post detail',
    postedAt: now,
    createdAt: now,
    metrics: {
      likes: 0,
      comments: 0,
      shares: 0,
    },
  };
}

// ============================================
// Monitored Pages
// ============================================

// POST /api/v1/organic-viral/pages - Add a monitored Facebook page
app.post('/pages', async (c) => {
  const user = c.get('user');

  let body: CreatePageBody;
  try {
    body = await c.req.json<CreatePageBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!isNonEmptyString(body.pageUrl)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageUrl is required',
    }, 400);
  }

  if (!isValidUrl(body.pageUrl)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageUrl must be a valid URL',
    }, 400);
  }

  if (body.pageName !== undefined && !isNonEmptyString(body.pageName)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageName must be a non-empty string',
    }, 400);
  }

  if (body.pageCategory !== undefined && !isNonEmptyString(body.pageCategory)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageCategory must be a non-empty string',
    }, 400);
  }

  try {
    const now = new Date().toISOString();
    const page: OrganicViralPage = {
      id: generateId(),
      orgId: user.orgId,
      pageUrl: body.pageUrl,
      pageName: body.pageName?.trim() || undefined,
      pageCategory: body.pageCategory?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    // TODO(synthetica-backlog): Persist monitored page in D1 and enqueue metadata enrichment.

    return c.json<ApiResponse<OrganicViralPage>>({
      success: true,
      data: page,
    }, 201);
  } catch (error) {
    console.error('Error creating organic viral page:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to create monitored page',
    }, 500);
  }
});

// GET /api/v1/organic-viral/pages - List monitored pages for org
app.get('/pages', async (c) => {
  const user = c.get('user');

  try {
    // TODO(synthetica-backlog): Fetch monitored pages for the org from D1.
    const pages: OrganicViralPage[] = [];
    void user.orgId;

    return c.json<ApiResponse<OrganicViralPage[]>>({
      success: true,
      data: pages,
    });
  } catch (error) {
    console.error('Error fetching organic viral pages:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch monitored pages',
    }, 500);
  }
});

// DELETE /api/v1/organic-viral/pages/:id - Remove a monitored page
app.delete('/pages/:id', async (c) => {
  const user = c.get('user');
  const pageId = c.req.param('id');

  if (!isNonEmptyString(pageId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Page ID is required',
    }, 400);
  }

  try {
    // TODO(synthetica-backlog): Verify org ownership and delete monitored page from D1.
    void user.orgId;

    return c.json<ApiResponse<{ id: string; deleted: true }>>({
      success: true,
      data: {
        id: pageId,
        deleted: true,
      },
    });
  } catch (error) {
    console.error('Error deleting organic viral page:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to delete monitored page',
    }, 500);
  }
});

// ============================================
// Posts
// ============================================

// POST /api/v1/organic-viral/posts/ingest - Ingest individual post URLs
app.post('/posts/ingest', async (c) => {
  const user = c.get('user');

  let body: IngestPostsBody;
  try {
    body = await c.req.json<IngestPostsBody>();
  } catch {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Invalid JSON body',
    }, 400);
  }

  if (!Array.isArray(body.urls) || body.urls.length === 0) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'urls must be a non-empty array',
    }, 400);
  }

  const normalizedUrls = body.urls.map((url) => typeof url === 'string' ? url.trim() : '');
  if (normalizedUrls.some((url) => url.length === 0 || !isValidUrl(url))) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Each URL must be a valid absolute URL',
    }, 400);
  }

  if (body.pageId !== undefined && !isNonEmptyString(body.pageId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageId must be a non-empty string',
    }, 400);
  }

  try {
    // TODO(synthetica-backlog): Verify page ownership, normalize post URLs, and queue ingestion/scoring jobs.
    void user.orgId;

    return c.json<ApiResponse<{
      ingestionId: string;
      accepted: number;
      pageId?: string;
      status: 'queued';
    }>>({
      success: true,
      data: {
        ingestionId: generateId(),
        accepted: normalizedUrls.length,
        pageId: body.pageId?.trim() || undefined,
        status: 'queued',
      },
    }, 202);
  } catch (error) {
    console.error('Error ingesting organic viral posts:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to ingest post URLs',
    }, 500);
  }
});

// GET /api/v1/organic-viral/posts - List posts
app.get('/posts', async (c) => {
  const user = c.get('user');
  const page = parsePositiveInteger(c.req.query('page'), 1);
  const limit = parsePositiveInteger(c.req.query('limit'), DEFAULT_PAGE_SIZE);

  if (page === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'page must be a positive integer',
    }, 400);
  }

  if (limit === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'limit must be a positive integer',
    }, 400);
  }

  const sortByQuery = c.req.query('sortBy');
  const sortOrderQuery = c.req.query('sortOrder');
  const postTypeQuery = c.req.query('postType');
  const pageIdQuery = c.req.query('pageId');
  const minViralScoreQuery = c.req.query('minViralScore');
  const dateFrom = parseDate(c.req.query('dateFrom'));
  const dateTo = parseDate(c.req.query('dateTo'));

  const sortBy: OrganicViralSortBy = sortByQuery === 'viralScore' || sortByQuery === 'createdAt'
    ? sortByQuery
    : 'postedAt';

  if (sortByQuery !== undefined && !['postedAt', 'viralScore', 'createdAt'].includes(sortByQuery)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'sortBy must be one of postedAt, viralScore, or createdAt',
    }, 400);
  }

  const sortOrder: OrganicViralSortOrder = sortOrderQuery === 'asc' ? 'asc' : 'desc';
  if (sortOrderQuery !== undefined && sortOrderQuery !== 'asc' && sortOrderQuery !== 'desc') {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'sortOrder must be asc or desc',
    }, 400);
  }

  let postType: OrganicViralPostType | undefined;
  if (postTypeQuery !== undefined) {
    if (!['post', 'reel', 'video', 'image', 'carousel', 'text'].includes(postTypeQuery)) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'postType must be one of post, reel, video, image, carousel, or text',
      }, 400);
    }

    postType = postTypeQuery as OrganicViralPostType;
  }

  if (pageIdQuery !== undefined && !isNonEmptyString(pageIdQuery)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'pageId must be a non-empty string',
    }, 400);
  }

  let minViralScore: number | undefined;
  if (minViralScoreQuery !== undefined) {
    const parsed = Number(minViralScoreQuery);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return c.json<ApiResponse<never>>({
        success: false,
        error: 'minViralScore must be a non-negative number',
      }, 400);
    }

    minViralScore = parsed;
  }

  if (dateFrom === null || dateTo === null) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'dateFrom and dateTo must be valid dates',
    }, 400);
  }

  if (dateFrom && dateTo && Date.parse(dateFrom) > Date.parse(dateTo)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'dateFrom must be earlier than or equal to dateTo',
    }, 400);
  }

  const query: OrganicViralPostsQuery = {
    page,
    limit: Math.min(limit, MAX_PAGE_SIZE),
    sortBy,
    sortOrder,
    postType,
    pageId: pageIdQuery?.trim() || undefined,
    minViralScore,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  };

  try {
    // TODO(synthetica-backlog): Query Neon analytics store with org scoping and filters.
    void user.orgId;
    void query;

    return c.json<PaginatedResponse<OrganicViralPost>>({
      success: true,
      data: [],
      pagination: {
        page: query.page,
        pageSize: query.limit,
        total: 0,
        totalPages: 0,
      },
    });
  } catch (error) {
    console.error('Error fetching organic viral posts:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch posts',
    }, 500);
  }
});

// GET /api/v1/organic-viral/posts/:id - Get post detail
app.get('/posts/:id', async (c) => {
  const user = c.get('user');
  const postId = c.req.param('id');

  if (!isNonEmptyString(postId)) {
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Post ID is required',
    }, 400);
  }

  try {
    // TODO(synthetica-backlog): Load post detail from Neon and verify org ownership via page/org mapping.
    const post = buildPlaceholderPost(user.orgId, postId);

    return c.json<ApiResponse<OrganicViralPost>>({
      success: true,
      data: post,
    });
  } catch (error) {
    console.error('Error fetching organic viral post:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch post detail',
    }, 500);
  }
});

// ============================================
// Scan Jobs
// ============================================

// POST /api/v1/organic-viral/scan - Trigger an on-demand scan
app.post('/scan', async (c) => {
  const user = c.get('user');

  try {
    const now = new Date().toISOString();
    const scanJob: OrganicViralScanJob = {
      id: generateId(),
      orgId: user.orgId,
      scanType: 'manual',
      status: 'queued',
      pagesScanned: 0,
      newPostsFound: 0,
      viralPostsFound: 0,
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    // TODO(synthetica-backlog): Persist scan job in D1 and trigger background scraping/scoring.

    return c.json<ApiResponse<OrganicViralScanJob>>({
      success: true,
      data: scanJob,
    }, 202);
  } catch (error) {
    console.error('Error triggering organic viral scan:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to trigger scan',
    }, 500);
  }
});

// GET /api/v1/organic-viral/scans - List scan history
app.get('/scans', async (c) => {
  const user = c.get('user');

  try {
    // TODO(synthetica-backlog): Fetch scan history from D1 for the org.
    const scans: OrganicViralScanJob[] = [];
    void user.orgId;

    return c.json<ApiResponse<OrganicViralScanJob[]>>({
      success: true,
      data: scans,
    });
  } catch (error) {
    console.error('Error fetching organic viral scans:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch scan history',
    }, 500);
  }
});

// ============================================
// Highlights
// ============================================

// GET /api/v1/organic-viral/highlights - Top viral posts from the last 7 days
app.get('/highlights', async (c) => {
  const user = c.get('user');

  try {
    // TODO(synthetica-backlog): Query top 10 posts by viral_score from the last 7 days in Neon.
    const highlights: OrganicViralPost[] = [];
    void user.orgId;

    return c.json<ApiResponse<OrganicViralPost[]>>({
      success: true,
      data: highlights,
    });
  } catch (error) {
    console.error('Error fetching organic viral highlights:', error);
    return c.json<ApiResponse<never>>({
      success: false,
      error: 'Failed to fetch viral highlights',
    }, 500);
  }
});

export default app;
