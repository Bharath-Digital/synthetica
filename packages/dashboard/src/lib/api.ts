import type {
  ApiResponse,
  Brand,
  CreateBrandInput,
  StrategySession,
  CreateSessionInput,
  CISEPack,
  BuildCISEPackInput,
  ShadowReport,
  AssetUploadResponse,
  Prediction,
  BriefCard,
  OrganicViralTimingSnapshot as SharedOrganicViralTimingSnapshot,
} from '@synthetica/shared';
import { getAccessToken } from './supabase';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

export interface StrategyMatrixData {
  sessionId?: string;
  predictions?: Prediction[];
  summary?: {
    totalCells?: number;
    avgScore?: number;
    topPerformer?: Prediction;
    consensusRate?: number;
  };
}

export interface StrategyBrief extends BriefCard {
  id: string;
  angle: string;
  format: string;
  personaType: string;
  score: number;
  percentileRank: number;
}

export interface StrategyInsight {
  id: string;
  type: 'recommendation' | 'warning' | 'opportunity';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  supportingData: Array<{
    metric: string;
    value: number;
    benchmark: number;
  }>;
  suggestedActions: string[];
}

export interface PopulationWeightEntry {
  nccs: string;
  weight: number;
  urbanRuralRatio: number;
  digitalAccess: number;
  spendingPower: number;
}

export interface PopulationWeightMatrix {
  category: string;
  geo: string;
  entries: PopulationWeightEntry[];
  biasCorrections: Array<{
    segment: string;
    reason: string;
    multiplier: number;
  }>;
  computedAt: string;
}

export interface ShadowCampaignData {
  id: string;
  name: string;
  status: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  ctr: number;
  cpc: number;
  roas: number;
  [key: string]: unknown;
}

export interface ShadowImportSummary {
  total: number;
  imported: number;
  skipped: number;
  errors: Array<{
    row: number;
    reason: string;
  }>;
}

export interface OrganicViralMonitoredPage {
  id: string;
  pageUrl: string;
  pageName?: string | null;
  createdAt?: string;
  updatedAt?: string;
  lastScannedAt?: string | null;
  [key: string]: unknown;
}

export interface OrganicViralPost {
  id: string;
  pageId?: string;
  postUrl?: string;
  content?: string;
  type?: string;
  likes?: number;
  comments?: number;
  shares?: number;
  viralScore?: number;
  postedAt?: string;
  [key: string]: unknown;
}

export interface OrganicViralHighlight {
  id?: string;
  title?: string;
  description?: string;
  weekStart?: string;
  weekEnd?: string;
  [key: string]: unknown;
}

export interface OrganicViralScan {
  id: string;
  status?: string;
  startedAt?: string;
  completedAt?: string | null;
  pagesScanned?: number;
  postsFound?: number;
  [key: string]: unknown;
}

export type OrganicViralTimingSnapshot = SharedOrganicViralTimingSnapshot;

export interface ViralPostsParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  pageId?: string;
}

export interface CreativeGenerateInput {
  briefId?: string;
  brandVoice?: string | Record<string, unknown>;
  options?: Record<string, unknown>;
}

export interface CreativeAssetRecord {
  id?: string;
  label?: string;
  score?: number;
  headline?: string;
  bodyCopy?: string;
  cta?: string;
  imagePrompt?: string | { prompt?: string; [key: string]: unknown };
  videoScript?: string | Record<string, unknown>;
  socialCaptions?: Record<string, string>;
  copy?: {
    headline?: string;
    body?: string;
    bodyCopy?: string;
    cta?: string;
  };
  [key: string]: unknown;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Network request failed';
}

async function fetchApiFromEndpoints<T>(
  endpoints: string[],
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  let lastError = 'Request failed';

  for (const endpoint of endpoints) {
    const response = await fetchApi<T>(endpoint, options);
    if (response.success) {
      return response;
    }

    lastError = response.error;
  }

  return {
    success: false,
    error: lastError,
  };
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  try {
    const token = await getAccessToken();
    const headers: HeadersInit = {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    };

    if (token) {
      (headers as Record<string, string>).Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
    });

    const contentType = response.headers.get('content-type') ?? '';
    const data = contentType.includes('application/json')
      ? await response.json()
      : null;

    if (!response.ok) {
      return {
        success: false,
        error:
          data &&
          typeof data === 'object' &&
          'error' in data &&
          typeof data.error === 'string'
            ? data.error
            : `HTTP error ${response.status}`,
      };
    }

    if (
      data &&
      typeof data === 'object' &&
      'success' in data &&
      typeof data.success === 'boolean'
    ) {
      return data as ApiResponse<T>;
    }

    return {
      success: true,
      data: data as T,
    };
  } catch (error) {
    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// ============================================
// Brands API
// ============================================

export async function getBrands(): Promise<ApiResponse<Brand[]>> {
  return fetchApi<Brand[]>('/api/v1/brands');
}

export async function getBrand(id: string): Promise<ApiResponse<Brand>> {
  return fetchApi<Brand>(`/api/v1/brands/${id}`);
}

export async function createBrand(
  input: CreateBrandInput
): Promise<ApiResponse<Brand>> {
  return fetchApi<Brand>('/api/v1/brands', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// ============================================
// Strategy Sessions API
// ============================================

export async function createStrategySession(
  input: CreateSessionInput
): Promise<ApiResponse<StrategySession>> {
  return fetchApi<StrategySession>('/api/v1/strategy/sessions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getStrategySessions(): Promise<ApiResponse<StrategySession[]>> {
  return fetchApi<StrategySession[]>('/api/v1/strategy/sessions');
}

export async function getStrategySession(
  id: string
): Promise<ApiResponse<StrategySession>> {
  return fetchApi<StrategySession>(`/api/v1/strategy/sessions/${id}`);
}

export async function getStrategyMatrix(
  sessionId: string
): Promise<ApiResponse<StrategyMatrixData>> {
  return fetchApi<StrategyMatrixData>(
    `/api/v1/strategy/sessions/${sessionId}/matrix`
  );
}

export async function getStrategyBriefs(
  sessionId: string
): Promise<ApiResponse<StrategyBrief[]>> {
  return fetchApi<StrategyBrief[]>(
    `/api/v1/strategy/sessions/${sessionId}/briefs`
  );
}

export async function getStrategyInsights(
  sessionId: string
): Promise<ApiResponse<StrategyInsight[]>> {
  return fetchApi<StrategyInsight[]>(
    `/api/v1/strategy/sessions/${sessionId}/insights`
  );
}

// ============================================
// CISE API
// ============================================

export async function getCISEPacks(): Promise<ApiResponse<CISEPack[]>> {
  return fetchApi<CISEPack[]>('/api/v1/cise/packs');
}

export async function buildCISEPack(
  input: BuildCISEPackInput
): Promise<ApiResponse<CISEPack>> {
  return fetchApi<CISEPack>('/api/v1/cise/build', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getCISEPackById(
  packId: string,
  fallback?: { category: string; geo: string }
): Promise<ApiResponse<CISEPack>> {
  const endpoints = [`/api/v1/cise/packs/${encodeURIComponent(packId)}`];

  if (fallback) {
    endpoints.push(
      `/api/v1/cise/packs/${encodeURIComponent(fallback.category)}/${encodeURIComponent(fallback.geo)}`
    );
  }

  return fetchApiFromEndpoints<CISEPack>(endpoints);
}

export async function getCISEPackByCategoryGeo(
  category: string,
  geo: string
): Promise<ApiResponse<CISEPack>> {
  return fetchApi<CISEPack>(
    `/api/v1/cise/packs/${encodeURIComponent(category)}/${encodeURIComponent(geo)}`
  );
}

export async function getCISEReport(packId: string) {
  return fetchApi<{
    packId: string;
    generatedAt: string;
    summary: Record<string, number>;
    keyInsights: string[];
    recommendedAngles: Array<{
      angle: string;
      description: string;
      confidence: number;
    }>;
  }>(`/api/v1/cise/${packId}/report`);
}

// ============================================
// Shadow Mode API
// ============================================

export async function connectShadowAccount(input: {
  brandId: string;
  accessToken: string;
  adAccountId: string;
}) {
  return fetchApi<{
    brandId: string;
    adAccountId: string;
    connectedAt: string;
  }>('/api/v1/shadow/connect', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getShadowReport(
  brandId: string,
  startDate?: string,
  endDate?: string
): Promise<ApiResponse<ShadowReport>> {
  const params = new URLSearchParams();
  if (startDate) params.set('start', startDate);
  if (endDate) params.set('end', endDate);

  const queryString = params.toString();
  const url = `/api/v1/shadow/${brandId}/report${queryString ? `?${queryString}` : ''}`;

  return fetchApi<ShadowReport>(url);
}

export async function getShadowCampaigns(
  brandId?: string
): Promise<ApiResponse<ShadowCampaignData[] | { campaigns: ShadowCampaignData[] }>> {
  const params = new URLSearchParams();
  if (brandId) {
    params.set('brandId', brandId);
  }

  const queryString = params.toString();
  const url = `/api/v1/shadow/campaigns${queryString ? `?${queryString}` : ''}`;

  return fetchApi<ShadowCampaignData[] | { campaigns: ShadowCampaignData[] }>(
    url
  );
}

export async function importShadowCampaigns(
  file: File,
  brandId: string
): Promise<ApiResponse<ShadowImportSummary>> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('brandId', brandId);

  return fetchApiFromEndpoints<ShadowImportSummary>(
    ['/api/v1/shadow/import', '/api/v1/shadow/import/csv'],
    {
      method: 'POST',
      body: formData,
    }
  );
}

export async function getPopulationWeights(
  category: string,
  geo: string
): Promise<ApiResponse<PopulationWeightMatrix>> {
  const params = new URLSearchParams({
    category,
    geo,
    state: geo,
  });

  return fetchApiFromEndpoints<PopulationWeightMatrix>([
    `/api/v1/demographics/population-weights?${params.toString()}`,
    `/api/v1/demographics/weights/${encodeURIComponent(category)}/${encodeURIComponent(geo)}`,
  ]);
}

// ============================================
// Organic Viral API
// ============================================

export async function fetchMonitoredPages(): Promise<
  ApiResponse<OrganicViralMonitoredPage[]>
> {
  return fetchApi<OrganicViralMonitoredPage[]>('/api/v1/organic-viral/pages');
}

export async function addMonitoredPage(
  pageUrl: string,
  pageName?: string
): Promise<ApiResponse<OrganicViralMonitoredPage>> {
  return fetchApi<OrganicViralMonitoredPage>('/api/v1/organic-viral/pages', {
    method: 'POST',
    body: JSON.stringify({
      pageUrl,
      ...(pageName ? { pageName } : {}),
    }),
  });
}

export async function deleteMonitoredPage(
  id: string
): Promise<ApiResponse<{ id: string; deleted: boolean; [key: string]: unknown }>> {
  return fetchApi<{ id: string; deleted: boolean; [key: string]: unknown }>(
    `/api/v1/organic-viral/pages/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function fetchViralPosts(
  params?: ViralPostsParams
): Promise<ApiResponse<OrganicViralPost[]>> {
  const searchParams = new URLSearchParams();

  if (params?.page !== undefined) {
    searchParams.set('page', String(params.page));
  }

  if (params?.limit !== undefined) {
    searchParams.set('limit', String(params.limit));
  }

  if (params?.sortBy) {
    searchParams.set('sortBy', params.sortBy);
  }

  if (params?.pageId) {
    searchParams.set('pageId', params.pageId);
  }

  const queryString = searchParams.toString();
  const url = `/api/v1/organic-viral/posts${queryString ? `?${queryString}` : ''}`;

  return fetchApi<OrganicViralPost[]>(url);
}

export async function fetchViralHighlights(): Promise<
  ApiResponse<OrganicViralHighlight[] | Record<string, unknown>>
> {
  return fetchApi<OrganicViralHighlight[] | Record<string, unknown>>(
    '/api/v1/organic-viral/highlights'
  );
}

export async function fetchOptimalTiming(
  pageId?: string
): Promise<ApiResponse<OrganicViralTimingSnapshot | Record<string, unknown>>> {
  const searchParams = new URLSearchParams();

  if (pageId) {
    searchParams.set('pageId', pageId);
  }

  const queryString = searchParams.toString();
  return fetchApi<OrganicViralTimingSnapshot | Record<string, unknown>>(
    `/api/v1/organic-viral/timing/optimal${queryString ? `?${queryString}` : ''}`
  );
}

export async function triggerScan(): Promise<
  ApiResponse<{
    id?: string;
    scanId?: string;
    status?: string;
    startedAt?: string;
    [key: string]: unknown;
  }>
> {
  return fetchApi<{
    id?: string;
    scanId?: string;
    status?: string;
    startedAt?: string;
    [key: string]: unknown;
  }>('/api/v1/organic-viral/scan', {
    method: 'POST',
  });
}

export async function fetchScanHistory(): Promise<ApiResponse<OrganicViralScan[]>> {
  return fetchApi<OrganicViralScan[]>('/api/v1/organic-viral/scans');
}

export interface BatchScrapeEnrichResult {
  scanAll?: { jobIds: string[]; pagesQueued: number };
  enrich?: { postsEnriched: number; postsQueued: number; postsUpdated: number };
}

export async function triggerBatchScrapeAndEnrich(): Promise<ApiResponse<BatchScrapeEnrichResult>> {
  const results: BatchScrapeEnrichResult = {};

  // Step 1: Queue scans for all active pages
  const scanRes = await fetchApi<{ jobIds: string[]; pagesQueued: number }>('/api/v1/batch/scan-all', {
    method: 'POST',
  });
  if (scanRes.success) {
    results.scanAll = scanRes.data;
  }

  // Step 2: Queue enrichment for pending posts
  const enrichRes = await fetchApi<{ postsEnriched: number; postsQueued: number; postsUpdated: number }>('/api/v1/batch/enrich', {
    method: 'POST',
  });
  if (enrichRes.success) {
    results.enrich = enrichRes.data;
  }

  return { success: true, data: results };
}

export interface IngestResult {
  ingestionId: string;
  pageId?: string;
  detectedPages?: Array<{ pageUrl: string; pageId: string }>;
  ingested: number;
  failed: number;
  posts: OrganicViralPost[];
}

export async function ingestPostUrls(
  urls: string[],
  pageId?: string,
): Promise<ApiResponse<IngestResult>> {
  return fetchApi<IngestResult>('/api/v1/organic-viral/posts/ingest', {
    method: 'POST',
    body: JSON.stringify({ urls, pageId }),
  });
}

export interface ScreenshotIngestResult {
  extracted: {
    pageName: string;
    caption: string;
    likes: number;
    comments: number;
    shares: number;
    postType: string;
    postedAgo: string;
  };
  page: {
    id: string;
    pageName: string | null;
    pageUrl: string;
    isNew: boolean;
  };
  post: OrganicViralPost;
}

export async function ingestScreenshot(
  file: File,
): Promise<ApiResponse<ScreenshotIngestResult>> {
  const formData = new FormData();
  formData.append('screenshot', file);

  // Can't use fetchApi directly since it sets Content-Type to application/json
  const apiUrl = API_URL;
  const token = await getAccessToken();

  if (!token) {
    return { success: false, error: 'Not authenticated — please log in again' };
  }

  const response = await fetch(`${apiUrl}/api/v1/organic-viral/posts/ingest-screenshot`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
    body: formData,
  });

  return response.json() as Promise<ApiResponse<ScreenshotIngestResult>>;
}

// ============================================
// Creative API
// ============================================

export async function generateCreativeAssets(
  input: CreativeGenerateInput
): Promise<ApiResponse<{ message?: string; briefId?: string; [key: string]: unknown }>> {
  return fetchApi<{ message?: string; briefId?: string; [key: string]: unknown }>(
    '/api/v1/creative/generate',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

export async function getCreativeAssets(): Promise<
  ApiResponse<
    | CreativeAssetRecord[]
    | {
        assets?: CreativeAssetRecord[];
        variants?: CreativeAssetRecord[];
        items?: CreativeAssetRecord[];
        creativeSets?: CreativeAssetRecord[];
      }
  >
> {
  return fetchApi<
    | CreativeAssetRecord[]
    | {
        assets?: CreativeAssetRecord[];
        variants?: CreativeAssetRecord[];
        items?: CreativeAssetRecord[];
        creativeSets?: CreativeAssetRecord[];
      }
  >('/api/v1/creative/assets');
}

// ============================================
// Assets API
// ============================================

export async function uploadAsset(
  file: File
): Promise<ApiResponse<AssetUploadResponse>> {
  try {
    const token = await getAccessToken();
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_URL}/api/v1/assets/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });

    return response.json();
  } catch (error) {
    return {
      success: false,
      error: getErrorMessage(error),
    };
  }
}

// ============================================
// Health API
// ============================================

export interface SystemHealthResponse {
  status: 'healthy' | 'degraded' | 'down';
  version: string;
  timestamp: string;
  checks: Record<string, 'healthy' | 'degraded' | 'down' | 'unknown'>;
}

export async function getSystemHealth(): Promise<ApiResponse<SystemHealthResponse>> {
  return fetchApi<SystemHealthResponse>('/api/v1/health');
}

/** @deprecated Use getSystemHealth instead */
export const getHealth = getSystemHealth;
