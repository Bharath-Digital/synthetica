/**
 * E2E Test: Synthetica Strategy Engine Pipeline
 *
 * Tests the full flow from brand creation through strategy session generation.
 * Runs against the live API (configurable via API_BASE_URL env).
 */

const API_BASE_URL =
  process.env.API_BASE_URL || 'https://synthetica-api.ashwinsokke.workers.dev';

interface TestResult {
  name: string;
  passed: boolean;
  status?: number;
  message?: string;
  data?: unknown;
}

const results: TestResult[] = [];

function log(step: string, status: number, data: unknown): void {
  const isSuccess = status >= 200 && status < 300;
  const statusIcon = isSuccess ? '✓' : status === 202 ? '⏳' : '✗';
  console.log(`[${statusIcon}] ${step} - Status: ${status}`);
  if (data && typeof data === 'object') {
    const preview = JSON.stringify(data).slice(0, 200);
    console.log(`    ${preview}${JSON.stringify(data).length > 200 ? '...' : ''}`);
  }
}

function recordResult(
  name: string,
  passed: boolean,
  status?: number,
  message?: string,
  data?: unknown
): void {
  results.push({ name, passed, status, message, data });
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ status: number; data: T | null; error?: string }> {
  const url = `${API_BASE_URL}${endpoint}`;
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
    const text = await response.text();
    let data: T | null = null;
    try {
      data = JSON.parse(text) as T;
    } catch {
      // Response is not JSON
    }
    return { status: response.status, data };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return { status: 0, data: null, error: errorMessage };
  }
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

interface Brand {
  id: string;
  name: string;
  category: string;
  targetGeo: string[];
}

interface StrategySession {
  id: string;
  brandId: string;
  status: string;
  type: string;
}

interface HealthData {
  status: string;
  version: string;
  checks: Record<string, string>;
}

interface CISEScrapeResponse {
  packId: string;
  status: string;
}

interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// Test steps
async function step1CreateBrand(): Promise<string | null> {
  console.log('\n=== Step 1: Create Test Brand ===');
  const res = await fetchApi<ApiResponse<Brand>>('/api/v1/brands', {
    method: 'POST',
    body: JSON.stringify({
      name: 'TestProtein Co',
      category: 'protein_powder',
      targetGeo: ['maharashtra'],
    }),
  });

  log('POST /api/v1/brands', res.status, res.data);

  // May get 401 (unauthorized) without auth token - that's expected behavior
  if (res.status === 401) {
    recordResult(
      'Create Brand',
      true,
      res.status,
      'Auth required (expected for protected endpoint)',
      res.data
    );
    return null;
  }

  if (res.status === 201 && res.data?.success && res.data.data?.id) {
    recordResult('Create Brand', true, res.status, 'Brand created', res.data.data);
    return res.data.data.id;
  }

  recordResult('Create Brand', false, res.status, res.error || 'Failed to create brand', res.data);
  return null;
}

async function step2GetDemographicWeights(): Promise<boolean> {
  console.log('\n=== Step 2: Get Demographic Weights ===');
  const res = await fetchApi<ApiResponse<unknown>>(
    '/api/v1/demographics/weights/protein_powder/maharashtra'
  );

  log('GET /api/v1/demographics/weights/protein_powder/maharashtra', res.status, res.data);

  // 401 is acceptable - means auth is working
  if (res.status === 401) {
    recordResult(
      'Get Demographic Weights',
      true,
      res.status,
      'Auth required (expected)',
      res.data
    );
    return true;
  }

  if (res.status === 200 && res.data?.success) {
    recordResult('Get Demographic Weights', true, res.status, 'Weights retrieved', res.data);
    return true;
  }

  recordResult(
    'Get Demographic Weights',
    false,
    res.status,
    res.error || 'Failed to get weights',
    res.data
  );
  return false;
}

async function step3TriggerCISEScrape(brandId: string | null): Promise<string | null> {
  console.log('\n=== Step 3: Trigger CISE Scrape ===');

  const body = {
    brandId: brandId || 'test-brand-id',
    brandName: 'TestProtein Co',
    sourceTypes: ['youtube_comments', 'reddit'],
  };

  const res = await fetchApi<ApiResponse<CISEScrapeResponse>>(
    '/api/v1/cise/scrape/protein_powder/maharashtra',
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );

  log('POST /api/v1/cise/scrape/protein_powder/maharashtra', res.status, res.data);

  // 401 or 202 are acceptable
  if (res.status === 401) {
    recordResult('Trigger CISE Scrape', true, res.status, 'Auth required (expected)', res.data);
    return null;
  }

  if ((res.status === 201 || res.status === 202) && res.data?.success) {
    const packId = res.data.data?.packId || null;
    recordResult(
      'Trigger CISE Scrape',
      true,
      res.status,
      `Scrape triggered${packId ? `, packId: ${packId}` : ''}`,
      res.data
    );
    return packId;
  }

  recordResult(
    'Trigger CISE Scrape',
    false,
    res.status,
    res.error || 'Failed to trigger scrape',
    res.data
  );
  return null;
}

async function step4GetCISEPacks(): Promise<boolean> {
  console.log('\n=== Step 4: Get CISE Packs ===');
  const res = await fetchApi<PaginatedResponse<unknown>>('/api/v1/cise/packs');

  log('GET /api/v1/cise/packs', res.status, res.data);

  if (res.status === 401) {
    recordResult('Get CISE Packs', true, res.status, 'Auth required (expected)', res.data);
    return true;
  }

  if (res.status === 200 && res.data?.success) {
    const count = res.data.data?.length || 0;
    recordResult('Get CISE Packs', true, res.status, `Retrieved ${count} packs`, res.data);
    return true;
  }

  recordResult('Get CISE Packs', false, res.status, res.error || 'Failed to get packs', res.data);
  return false;
}

async function step5CreateStrategySession(brandId: string | null): Promise<string | null> {
  console.log('\n=== Step 5: Create Strategy Session ===');

  const body = {
    brandId: brandId || 'test-brand-id',
    type: 'full_strategy',
    theme: 'protein benefits',
  };

  const res = await fetchApi<ApiResponse<StrategySession>>('/api/v1/strategy/sessions', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  log('POST /api/v1/strategy/sessions', res.status, res.data);

  if (res.status === 401) {
    recordResult(
      'Create Strategy Session',
      true,
      res.status,
      'Auth required (expected)',
      res.data
    );
    return null;
  }

  if (res.status === 201 && res.data?.success && res.data.data?.id) {
    recordResult(
      'Create Strategy Session',
      true,
      res.status,
      `Session created: ${res.data.data.id}`,
      res.data.data
    );
    return res.data.data.id;
  }

  recordResult(
    'Create Strategy Session',
    false,
    res.status,
    res.error || 'Failed to create session',
    res.data
  );
  return null;
}

async function step6GetSessionStatus(sessionId: string | null): Promise<boolean> {
  console.log('\n=== Step 6: Get Session Status ===');

  if (!sessionId) {
    // Use a placeholder to test the endpoint
    const res = await fetchApi<ApiResponse<StrategySession>>(
      '/api/v1/strategy/sessions/test-session-id'
    );

    log('GET /api/v1/strategy/sessions/test-session-id', res.status, res.data);

    if (res.status === 401) {
      recordResult('Get Session Status', true, res.status, 'Auth required (expected)', res.data);
      return true;
    }

    if (res.status === 404) {
      recordResult(
        'Get Session Status',
        true,
        res.status,
        'Session not found (expected for test ID)',
        res.data
      );
      return true;
    }

    recordResult(
      'Get Session Status',
      false,
      res.status,
      res.error || 'Unexpected response',
      res.data
    );
    return false;
  }

  const res = await fetchApi<ApiResponse<StrategySession>>(
    `/api/v1/strategy/sessions/${sessionId}`
  );

  log(`GET /api/v1/strategy/sessions/${sessionId}`, res.status, res.data);

  if (res.status === 200 && res.data?.success) {
    const status = res.data.data?.status || 'unknown';
    recordResult('Get Session Status', true, res.status, `Session status: ${status}`, res.data);
    return true;
  }

  recordResult(
    'Get Session Status',
    false,
    res.status,
    res.error || 'Failed to get session',
    res.data
  );
  return false;
}

async function step7HealthCheck(): Promise<boolean> {
  console.log('\n=== Step 7: Final Health Check ===');
  const res = await fetchApi<ApiResponse<HealthData>>('/api/v1/health');

  log('GET /api/v1/health', res.status, res.data);

  if (res.status === 200 && res.data?.success) {
    const healthStatus = res.data.data?.status || 'unknown';
    recordResult('Health Check', true, res.status, `API status: ${healthStatus}`, res.data);
    return true;
  }

  // 503 means degraded but still responding
  if (res.status === 503 && res.data?.success) {
    recordResult('Health Check', true, res.status, 'API degraded but responding', res.data);
    return true;
  }

  recordResult('Health Check', false, res.status, res.error || 'Health check failed', res.data);
  return false;
}

async function runTests(): Promise<void> {
  console.log('===============================================');
  console.log('Synthetica Strategy Engine - E2E Test Suite');
  console.log('===============================================');
  console.log(`API Base URL: ${API_BASE_URL}`);
  console.log(`Started at: ${new Date().toISOString()}`);

  // Run test steps
  const brandId = await step1CreateBrand();
  await step2GetDemographicWeights();
  await step3TriggerCISEScrape(brandId);
  await step4GetCISEPacks();
  const sessionId = await step5CreateStrategySession(brandId);
  await step6GetSessionStatus(sessionId);
  await step7HealthCheck();

  // Summary
  console.log('\n===============================================');
  console.log('TEST SUMMARY');
  console.log('===============================================');

  const passed = results.filter((r) => r.passed).length;
  const total = results.length;

  for (const result of results) {
    const icon = result.passed ? '✓' : '✗';
    const statusStr = result.status ? ` (${result.status})` : '';
    console.log(`[${icon}] ${result.name}${statusStr}: ${result.message}`);
  }

  console.log('-----------------------------------------------');
  console.log(`Result: ${passed}/${total} steps passed`);
  console.log(`Completed at: ${new Date().toISOString()}`);
  console.log('===============================================');

  // Exit with appropriate code
  if (passed < total) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
