import type { ApiResponse } from '@synthetica/shared';
import { getAccessToken } from './supabase';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';

type JsonValue = Record<string, unknown> | unknown[] | null;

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
      apikey: ANON_KEY,
      ...(options.headers || {}),
    };

    (headers as Record<string, string>).Authorization = `Bearer ${token || ANON_KEY}`;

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

  return fetchOrganicViralApi<JsonValue>(`/api/v1/organic-viral/posts?${queryParts.join('&')}`);
}
