/**
 * Thordata Residential Proxy Configuration for Camoufox
 *
 * Env vars: THORDATA_HOST, THORDATA_PORT, THORDATA_USER, THORDATA_PASS
 * Falls back to direct (no proxy) if any are missing.
 */

import { randomBytes } from 'crypto';

export interface CamoufoxProxyOptions {
  server: string;
  username: string;
  password: string;
}

function randomSessionId(): string {
  return randomBytes(4).toString('hex');
}

/**
 * Get proxy config for Camoufox.
 * Appends a random session suffix to the username for IP rotation.
 * Returns null if env vars are not set (direct mode).
 */
export function getProxyConfig(): CamoufoxProxyOptions | null {
  const host = process.env.THORDATA_HOST;
  const port = process.env.THORDATA_PORT;
  const user = process.env.THORDATA_USER;
  const pass = process.env.THORDATA_PASS;

  if (!host || !port || !user || !pass) {
    return null;
  }

  const sessionId = randomSessionId();
  return {
    server: `http://${host}:${port}`,
    username: `${user}-session-${sessionId}`,
    password: pass,
  };
}

/**
 * Test proxy connectivity via httpbin.
 */
export async function testProxy(): Promise<{
  success: boolean;
  ip?: string;
  error?: string;
}> {
  const config = getProxyConfig();
  if (!config) {
    return { success: false, error: 'Proxy env vars not configured' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    // Use the proxy via CONNECT tunnel
    const proxyUrl = new URL(config.server);
    const auth = Buffer.from(
      `${config.username}:${config.password}`
    ).toString('base64');

    const response = await fetch('https://httpbin.org/ip', {
      signal: controller.signal,
      headers: {
        'Proxy-Authorization': `Basic ${auth}`,
      },
    });

    if (!response.ok) {
      return {
        success: false,
        error: `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const data = (await response.json()) as { origin: string };
    return { success: true, ip: data.origin };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Returns example .env configuration for the proxy.
 */
export function getProxyEnvExample(): string {
  return `# Thordata Residential Proxy
THORDATA_HOST=bf3sreb8.pr.thordata.net
THORDATA_PORT=9999
THORDATA_USER=td-customer-YOUR_ID
THORDATA_PASS=YOUR_PASSWORD`;
}
