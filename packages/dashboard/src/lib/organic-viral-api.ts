import type {
  ApiResponse,
  CommentSentimentAnalysis,
  GeoArbitrageAnalysis,
  OrganicViralDecayAnalysis,
  OrganicViralVelocityRadar,
  SoundGenome,
  ViralDNA,
} from '@synthetica/shared';
import { getAccessToken } from './supabase';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

type JsonValue = Record<string, unknown> | unknown[] | null;

export interface OrganicViralCommentSentiment extends CommentSentimentAnalysis {
  id: string;
  postId: number;
  orgId: string;
  pageId: string;
  createdAt: string;
  updatedAt: string;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Network request failed';
}

async function fetchOrganicViralApi<T>(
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
      ? ((await response.json()) as JsonValue)
      : null;

    if (!response.ok) {
      const record =
        data !== null && typeof data === 'object' && !Array.isArray(data)
          ? (data as Record<string, unknown>)
          : {};

      return {
        success: false,
        error:
          (typeof record.error === 'string' && record.error) ||
          (typeof record.message === 'string' && record.message) ||
          `HTTP error ${response.status}`,
      };
    }

    if (
      data !== null &&
      typeof data === 'object' &&
      !Array.isArray(data) &&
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

export async function fetchPageDetail(pageId: string): Promise<ApiResponse<JsonValue>> {
  return fetchOrganicViralApi<JsonValue>(
    `/api/v1/organic-viral/pages/${encodeURIComponent(pageId)}`
  );
}

export async function fetchPagePosts(
  pageId: string,
  params: {
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: string;
    postType?: string;
    hookPattern?: string;
  } = {}
): Promise<ApiResponse<JsonValue>> {
  const queryParts = [`pageId=${encodeURIComponent(pageId)}`];

  if (params.page !== undefined) {
    queryParts.push(`page=${encodeURIComponent(String(params.page))}`);
  }

  if (params.limit !== undefined) {
    queryParts.push(`limit=${encodeURIComponent(String(params.limit))}`);
  }

  if (params.sortBy) {
    queryParts.push(`sortBy=${encodeURIComponent(params.sortBy)}`);
  }

  if (params.sortOrder) {
    queryParts.push(`sortOrder=${encodeURIComponent(params.sortOrder)}`);
  }

  if (params.postType) {
    queryParts.push(`postType=${encodeURIComponent(params.postType)}`);
  }

  if (params.hookPattern) {
    queryParts.push(`hookPattern=${encodeURIComponent(params.hookPattern)}`);
  }

  return fetchOrganicViralApi<JsonValue>(`/api/v1/organic-viral/posts?${queryParts.join('&')}`);
}

export async function fetchViralDNA(postId: string): Promise<ApiResponse<ViralDNA>> {
  return fetchOrganicViralApi<ViralDNA>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/dna`,
    {
      method: 'POST',
    }
  );
}

export async function fetchPostVelocity(
  postId: string,
  payload?: {
    likesCount?: number;
    viewsCount?: number;
  }
): Promise<ApiResponse<OrganicViralVelocityRadar>> {
  return fetchOrganicViralApi<OrganicViralVelocityRadar>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/velocity`,
    {
      method: 'POST',
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    }
  );
}

export async function fetchPostContagion(postId: string): Promise<ApiResponse<JsonValue>> {
  return fetchOrganicViralApi<JsonValue>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/contagion`
  );
}

export async function fetchSoundGenome(postId: string): Promise<ApiResponse<SoundGenome>> {
  return fetchOrganicViralApi<SoundGenome>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/sound-genome`,
    {
      method: 'POST',
    }
  );
}

export async function fetchPostDecay(
  postId: string
): Promise<ApiResponse<OrganicViralDecayAnalysis>> {
  return fetchOrganicViralApi<OrganicViralDecayAnalysis>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/decay`
  );
}

export async function fetchCommentSentiment(
  postId: string,
  options: {
    force?: boolean;
  } = {}
): Promise<ApiResponse<OrganicViralCommentSentiment>> {
  return fetchOrganicViralApi<OrganicViralCommentSentiment>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/sentiment`,
    {
      method: 'POST',
      body: JSON.stringify(options.force ? { force: true } : {}),
    }
  );
}

export async function analyzeHookPattern(
  postId: string,
  payload: {
    caption?: string | null;
    keyframes?: Array<{
      timestampSec: number;
      imageUrl?: string | null;
      description?: string | null;
      textOverlay?: string | null;
    }>;
  } = {}
): Promise<ApiResponse<JsonValue>> {
  return fetchOrganicViralApi<JsonValue>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/hook-pattern`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchPostGeoArbitrage(
  postId: string
): Promise<ApiResponse<GeoArbitrageAnalysis>> {
  return fetchOrganicViralApi<GeoArbitrageAnalysis>(
    `/api/v1/organic-viral/posts/${encodeURIComponent(postId)}/geo-arbitrage`
  );
}
