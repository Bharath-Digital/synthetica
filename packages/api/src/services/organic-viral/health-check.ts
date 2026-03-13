const HEALTH_CHECK_URL = 'https://www.facebook.com/Meta';
const HEALTH_CHECK_TIMEOUT_MS = 15_000;

export interface ScraperHealthStatus {
  status: 'healthy' | 'degraded' | 'down';
  lastCheckAt: string;
  scraperEndpointReachable: boolean;
  ogTagExtractionWorking: boolean;
  details: string;
  responseTimeMs: number;
}

/**
 * Check if the external scraper endpoint is reachable.
 */
export async function checkScraperEndpoint(
  scraperEndpointUrl: string | undefined,
): Promise<{ reachable: boolean; responseTimeMs: number; error?: string }> {
  if (!scraperEndpointUrl) {
    return {
      reachable: false,
      responseTimeMs: 0,
      error: 'SCRAPER_ENDPOINT_URL not configured',
    };
  }

  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);

  try {
    const response = await fetch(scraperEndpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageUrl: HEALTH_CHECK_URL, maxPosts: 1 }),
      signal: controller.signal,
    });

    const responseTimeMs = Date.now() - start;

    return {
      reachable: response.ok || response.status < 500,
      responseTimeMs,
      error: response.ok ? undefined : `HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      reachable: false,
      responseTimeMs: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Check if basic OG-tag scraping works (lightweight test).
 */
export async function checkOGTagExtraction(): Promise<{
  working: boolean;
  responseTimeMs: number;
  error?: string;
}> {
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);

  try {
    const response = await fetch(HEALTH_CHECK_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Synthetica/1.0)',
      },
      signal: controller.signal,
    });

    const responseTimeMs = Date.now() - start;

    if (!response.ok) {
      return { working: false, responseTimeMs, error: `HTTP ${response.status}` };
    }

    const html = await response.text();
    const hasOGTags = html.includes('og:title') || html.includes('og:description');

    return {
      working: hasOGTags,
      responseTimeMs,
      error: hasOGTags ? undefined : 'No OG tags found in response',
    };
  } catch (error) {
    return {
      working: false,
      responseTimeMs: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Run full health check suite.
 */
export async function runHealthCheck(
  scraperEndpointUrl: string | undefined,
): Promise<ScraperHealthStatus> {
  const [scraperResult, ogResult] = await Promise.all([
    checkScraperEndpoint(scraperEndpointUrl),
    checkOGTagExtraction(),
  ]);

  const totalResponseTime = Math.max(scraperResult.responseTimeMs, ogResult.responseTimeMs);

  let status: ScraperHealthStatus['status'];
  let details: string;

  if (scraperResult.reachable && ogResult.working) {
    status = 'healthy';
    details = 'All scraping methods operational';
  } else if (scraperResult.reachable || ogResult.working) {
    status = 'degraded';
    const issues: string[] = [];

    if (!scraperResult.reachable) {
      issues.push(`Scraper endpoint: ${scraperResult.error || 'unreachable'}`);
    }

    if (!ogResult.working) {
      issues.push(`OG extraction: ${ogResult.error || 'not working'}`);
    }

    details = `Partial functionality: ${issues.join('; ')}`;
  } else {
    status = 'down';
    details = `All scraping methods failing. Scraper: ${scraperResult.error}. OG: ${ogResult.error}`;
  }

  return {
    status,
    lastCheckAt: new Date().toISOString(),
    scraperEndpointReachable: scraperResult.reachable,
    ogTagExtractionWorking: ogResult.working,
    details,
    responseTimeMs: totalResponseTime,
  };
}
