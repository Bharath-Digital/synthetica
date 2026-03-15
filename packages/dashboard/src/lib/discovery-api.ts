import { getAccessToken } from './supabase';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

export interface DiscoveredPage {
  id: string;
  orgId: string;
  pageUrl: string;
  pageName: string | null;
  pageCategory: string | null;
  followerCount: number | null;
  source: string;
  status: 'suggested' | 'approved' | 'rejected' | 'monitoring';
  samplePosts: Array<{
    caption?: string;
    likes?: number;
    shares?: number;
    type?: string;
  }>;
  relevanceScore: number | null;
  rejectedReason: string | null;
  createdAt: string;
}

export interface DiscoveryStats {
  total: number;
  suggested: number;
  approved: number;
  rejected: number;
  monitoring: number;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Network request failed';
}

async function fetchDiscoveryApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T | null> {
  try {
    const token = await getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(
      `${API_URL}/api/organic-viral/discovery${endpoint}`,
      { ...options, headers }
    );

    if (!response.ok) {
      console.error(
        `Discovery API error: ${response.status} ${response.statusText}`
      );
      return null;
    }

    return (await response.json()) as T;
  } catch (error) {
    console.error('Discovery API error:', getErrorMessage(error));
    return null;
  }
}

export async function fetchDiscoveredPages(
  status?: string,
  limit = 50,
  offset = 0
): Promise<{ pages: DiscoveredPage[]; total: number } | null> {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  return fetchDiscoveryApi(`?${params.toString()}`);
}

export async function createDiscoveredPage(data: {
  pageUrl: string;
  pageName?: string;
  pageCategory?: string;
  followerCount?: number;
  source: string;
  samplePosts?: Array<{ caption?: string; likes?: number; shares?: number; type?: string }>;
}): Promise<DiscoveredPage | null> {
  return fetchDiscoveryApi('', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateDiscoveryStatus(
  id: string,
  status: 'approved' | 'rejected' | 'monitoring',
  reason?: string
): Promise<DiscoveredPage | null> {
  return fetchDiscoveryApi(`/${id}/status`, {
    method: 'POST',
    body: JSON.stringify({ status, reason }),
  });
}

export async function fetchDiscoveryStats(): Promise<DiscoveryStats | null> {
  return fetchDiscoveryApi('/stats');
}
