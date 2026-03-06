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
} from '@synthetica/shared';
import { getAccessToken } from './supabase';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8787';

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = await getAccessToken();

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    return {
      success: false,
      error: data.error || `HTTP error ${response.status}`,
    };
  }

  return data;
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
  return fetchApi<StrategySession>('/api/v1/strategy/session', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getStrategySession(
  id: string
): Promise<ApiResponse<StrategySession>> {
  return fetchApi<StrategySession>(`/api/v1/strategy/${id}`);
}

export async function getStrategyMatrix(sessionId: string) {
  return fetchApi<{
    sessionId: string;
    predictions: import('@synthetica/shared').Prediction[];
  }>(`/api/v1/strategy/${sessionId}/matrix`);
}

// ============================================
// CISE API
// ============================================

export async function buildCISEPack(
  input: BuildCISEPackInput
): Promise<ApiResponse<CISEPack>> {
  return fetchApi<CISEPack>('/api/v1/cise/build', {
    method: 'POST',
    body: JSON.stringify(input),
  });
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

// ============================================
// Assets API
// ============================================

export async function uploadAsset(
  file: File
): Promise<ApiResponse<AssetUploadResponse>> {
  const token = await getAccessToken();

  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/api/v1/assets/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  return response.json();
}

// ============================================
// Health API
// ============================================

export async function getHealth() {
  return fetchApi<{
    status: string;
    version: string;
    timestamp: string;
    checks: Record<string, string>;
  }>('/api/v1/health');
}
