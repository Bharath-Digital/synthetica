import { getAccessToken } from './supabase';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  'https://synthetica-api.ashwinsokke.workers.dev'
).replace(/\/$/, '');

export interface PageStatsResponse {
  totalPosts: number;
  viralPosts: number;
  avgEngagement: number;
  topContentType: string;
  lastScanAt: string | null;
  activeScanJob: boolean;
}

export async function fetchPageStats(pageId: string): Promise<PageStatsResponse | null> {
  try {
    const token = await getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}/api/organic-viral/pages/${pageId}/stats`, {
      headers,
    });

    if (!response.ok) {
      console.error(`Failed to fetch page stats: ${response.status}`);
      return null;
    }

    const data = await response.json();
    return data as PageStatsResponse;
  } catch (error) {
    console.error('Error fetching page stats:', error);
    return null;
  }
}
