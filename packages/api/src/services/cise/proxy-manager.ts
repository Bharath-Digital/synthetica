/**
 * Proxy Manager for CISE Scraper Anti-Detection
 *
 * Manages a pool of proxies with:
 * - Round-robin, random, or least-used rotation strategies
 * - Per-domain proxy assignment
 * - Health tracking (failures, latency, success rate)
 * - Automatic failover on proxy errors
 */

/** Proxy protocol type */
export type ProxyProtocol = 'http' | 'socks5';

/** Proxy rotation strategy */
export type ProxyRotationStrategy = 'round-robin' | 'random' | 'least-used';

/** Proxy configuration */
export interface ProxyConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  protocol: ProxyProtocol;
}

/** Internal proxy state with health metrics */
interface ProxyState {
  config: ProxyConfig;
  /** Total successful requests through this proxy */
  successes: number;
  /** Total failed requests through this proxy */
  failures: number;
  /** Consecutive failures (resets on success) */
  consecutiveFailures: number;
  /** Average latency in ms */
  avgLatencyMs: number;
  /** Total requests made */
  totalRequests: number;
  /** Last used timestamp */
  lastUsedAt: number;
  /** Whether proxy is currently healthy */
  isHealthy: boolean;
  /** Domains this proxy has been assigned to */
  assignedDomains: Set<string>;
}

/** Domain-specific proxy assignment */
interface DomainAssignment {
  domain: string;
  proxyIndex: number;
  assignedAt: number;
}

/** Proxy statistics */
export interface ProxyStats {
  totalProxies: number;
  healthyProxies: number;
  unhealthyProxies: number;
  proxies: Array<{
    host: string;
    port: number;
    protocol: ProxyProtocol;
    successes: number;
    failures: number;
    successRate: number;
    avgLatencyMs: number;
    isHealthy: boolean;
    totalRequests: number;
  }>;
}

/** Environment variables for proxy configuration */
export interface ProxyManagerEnv {
  /** Comma-separated list of proxies: host:port:user:pass or host:port */
  PROXY_LIST?: string;
  /** Rotation strategy: round-robin, random, or least-used */
  PROXY_ROTATION_STRATEGY?: string;
  /** Maximum consecutive failures before marking unhealthy */
  PROXY_MAX_FAILURES?: string;
  /** Domain assignment TTL in seconds */
  PROXY_DOMAIN_TTL?: string;
}

/** Default configuration */
const DEFAULT_MAX_CONSECUTIVE_FAILURES = 3;
const DEFAULT_DOMAIN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const HEALTH_RECOVERY_THRESHOLD = 0.5; // 50% success rate to recover

/**
 * Parses a proxy string into a ProxyConfig.
 * Format: host:port:username:password or host:port
 * Protocol prefix: http:// or socks5:// (default: http)
 */
function parseProxyString(proxyStr: string): ProxyConfig | null {
  const trimmed = proxyStr.trim();
  if (!trimmed) return null;

  let protocol: ProxyProtocol = 'http';
  let remaining = trimmed;

  // Check for protocol prefix
  if (remaining.startsWith('socks5://')) {
    protocol = 'socks5';
    remaining = remaining.slice(9);
  } else if (remaining.startsWith('http://')) {
    protocol = 'http';
    remaining = remaining.slice(7);
  }

  const parts = remaining.split(':');
  if (parts.length < 2) return null;

  const host = parts[0];
  const port = parseInt(parts[1]!, 10);

  if (!host || isNaN(port) || port < 1 || port > 65535) {
    return null;
  }

  const config: ProxyConfig = { host, port, protocol };

  if (parts.length >= 4) {
    config.username = parts[2];
    config.password = parts.slice(3).join(':'); // Password may contain colons
  } else if (parts.length === 3) {
    config.username = parts[2];
  }

  return config;
}

/**
 * Extracts the domain from a URL.
 */
function extractDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname;
  } catch {
    // Fallback: try to extract domain manually
    const match = url.match(/^(?:https?:\/\/)?([^/:]+)/);
    return match?.[1] ?? url;
  }
}

/**
 * ProxyManager manages a pool of proxies for scraper anti-detection.
 */
export class ProxyManager {
  private proxies: ProxyState[] = [];
  private domainAssignments: Map<string, DomainAssignment> = new Map();
  private roundRobinIndex = 0;
  private strategy: ProxyRotationStrategy;
  private maxConsecutiveFailures: number;
  private domainTtlMs: number;

  constructor(env: ProxyManagerEnv = {}) {
    // Parse rotation strategy
    const strategyStr = env.PROXY_ROTATION_STRATEGY?.toLowerCase() ?? 'round-robin';
    this.strategy = ['random', 'least-used'].includes(strategyStr)
      ? (strategyStr as ProxyRotationStrategy)
      : 'round-robin';

    this.maxConsecutiveFailures = parseInt(env.PROXY_MAX_FAILURES ?? '', 10) || DEFAULT_MAX_CONSECUTIVE_FAILURES;
    this.domainTtlMs = (parseInt(env.PROXY_DOMAIN_TTL ?? '', 10) || 30 * 60) * 1000;

    // Parse proxy list
    if (env.PROXY_LIST) {
      const proxyStrings = env.PROXY_LIST.split(',');
      for (const proxyStr of proxyStrings) {
        const config = parseProxyString(proxyStr);
        if (config) {
          this.proxies.push(this.createProxyState(config));
        }
      }
    }
  }

  /**
   * Creates initial proxy state.
   */
  private createProxyState(config: ProxyConfig): ProxyState {
    return {
      config,
      successes: 0,
      failures: 0,
      consecutiveFailures: 0,
      avgLatencyMs: 0,
      totalRequests: 0,
      lastUsedAt: 0,
      isHealthy: true,
      assignedDomains: new Set(),
    };
  }

  /**
   * Adds a proxy to the pool.
   */
  addProxy(config: ProxyConfig): void {
    this.proxies.push(this.createProxyState(config));
  }

  /**
   * Removes a proxy from the pool by host and port.
   */
  removeProxy(host: string, port: number): boolean {
    const index = this.proxies.findIndex(
      (p) => p.config.host === host && p.config.port === port
    );
    if (index !== -1) {
      this.proxies.splice(index, 1);
      return true;
    }
    return false;
  }

  /**
   * Gets a proxy for the target domain/URL.
   * Returns null if no healthy proxies are available.
   */
  getProxy(targetDomainOrUrl: string): ProxyConfig | null {
    if (this.proxies.length === 0) {
      return null;
    }

    const domain = extractDomain(targetDomainOrUrl);
    const now = Date.now();

    // Check for existing domain assignment
    const existingAssignment = this.domainAssignments.get(domain);
    if (existingAssignment) {
      const proxy = this.proxies[existingAssignment.proxyIndex];
      // Use existing assignment if still valid and proxy is healthy
      if (
        proxy &&
        proxy.isHealthy &&
        now - existingAssignment.assignedAt < this.domainTtlMs
      ) {
        proxy.lastUsedAt = now;
        return proxy.config;
      }
      // Clear stale assignment
      this.domainAssignments.delete(domain);
    }

    // Get healthy proxies
    const healthyIndices = this.proxies
      .map((p, i) => (p.isHealthy ? i : -1))
      .filter((i) => i !== -1);

    if (healthyIndices.length === 0) {
      // Try to recover unhealthy proxies
      this.attemptRecovery();
      const recoveredIndices = this.proxies
        .map((p, i) => (p.isHealthy ? i : -1))
        .filter((i) => i !== -1);

      if (recoveredIndices.length === 0) {
        return null;
      }
      healthyIndices.push(...recoveredIndices);
    }

    // Select proxy based on strategy
    let selectedIndex: number;
    switch (this.strategy) {
      case 'random':
        selectedIndex = healthyIndices[Math.floor(Math.random() * healthyIndices.length)]!;
        break;
      case 'least-used':
        selectedIndex = healthyIndices.reduce((minIdx, idx) => {
          const current = this.proxies[idx]!;
          const min = this.proxies[minIdx]!;
          return current.totalRequests < min.totalRequests ? idx : minIdx;
        }, healthyIndices[0]!);
        break;
      case 'round-robin':
      default:
        // Find next healthy proxy in round-robin order
        let attempts = 0;
        while (attempts < this.proxies.length) {
          this.roundRobinIndex = (this.roundRobinIndex + 1) % this.proxies.length;
          if (this.proxies[this.roundRobinIndex]?.isHealthy) {
            selectedIndex = this.roundRobinIndex;
            break;
          }
          attempts++;
        }
        selectedIndex = healthyIndices[0]!;
        break;
    }

    const selectedProxy = this.proxies[selectedIndex]!;
    selectedProxy.lastUsedAt = now;
    selectedProxy.assignedDomains.add(domain);

    // Create domain assignment
    this.domainAssignments.set(domain, {
      domain,
      proxyIndex: selectedIndex,
      assignedAt: now,
    });

    return selectedProxy.config;
  }

  /**
   * Marks a proxy as failed for a request.
   */
  markFailed(proxy: ProxyConfig, latencyMs?: number): void {
    const state = this.findProxyState(proxy);
    if (!state) return;

    state.failures++;
    state.consecutiveFailures++;
    state.totalRequests++;

    if (latencyMs !== undefined) {
      this.updateLatency(state, latencyMs);
    }

    // Mark unhealthy if too many consecutive failures
    if (state.consecutiveFailures >= this.maxConsecutiveFailures) {
      state.isHealthy = false;
    }
  }

  /**
   * Marks a proxy as successful for a request.
   */
  markSuccess(proxy: ProxyConfig, latencyMs?: number): void {
    const state = this.findProxyState(proxy);
    if (!state) return;

    state.successes++;
    state.consecutiveFailures = 0;
    state.totalRequests++;

    if (latencyMs !== undefined) {
      this.updateLatency(state, latencyMs);
    }

    // Potentially recover proxy health
    if (!state.isHealthy && this.getSuccessRate(state) >= HEALTH_RECOVERY_THRESHOLD) {
      state.isHealthy = true;
    }
  }

  /**
   * Gets proxy pool statistics.
   */
  getStats(): ProxyStats {
    const healthyCount = this.proxies.filter((p) => p.isHealthy).length;

    return {
      totalProxies: this.proxies.length,
      healthyProxies: healthyCount,
      unhealthyProxies: this.proxies.length - healthyCount,
      proxies: this.proxies.map((p) => ({
        host: p.config.host,
        port: p.config.port,
        protocol: p.config.protocol,
        successes: p.successes,
        failures: p.failures,
        successRate: this.getSuccessRate(p),
        avgLatencyMs: p.avgLatencyMs,
        isHealthy: p.isHealthy,
        totalRequests: p.totalRequests,
      })),
    };
  }

  /**
   * Returns whether any proxies are configured.
   */
  hasProxies(): boolean {
    return this.proxies.length > 0;
  }

  /**
   * Returns the number of healthy proxies.
   */
  getHealthyCount(): number {
    return this.proxies.filter((p) => p.isHealthy).length;
  }

  /**
   * Clears all domain assignments.
   */
  clearDomainAssignments(): void {
    this.domainAssignments.clear();
    for (const proxy of this.proxies) {
      proxy.assignedDomains.clear();
    }
  }

  /**
   * Resets all proxy health and statistics.
   */
  reset(): void {
    this.roundRobinIndex = 0;
    this.domainAssignments.clear();
    for (const proxy of this.proxies) {
      proxy.successes = 0;
      proxy.failures = 0;
      proxy.consecutiveFailures = 0;
      proxy.avgLatencyMs = 0;
      proxy.totalRequests = 0;
      proxy.lastUsedAt = 0;
      proxy.isHealthy = true;
      proxy.assignedDomains.clear();
    }
  }

  /**
   * Builds a proxy URL for use with fetch or HTTP client.
   */
  buildProxyUrl(proxy: ProxyConfig): string {
    const auth = proxy.username
      ? `${encodeURIComponent(proxy.username)}:${encodeURIComponent(proxy.password ?? '')}@`
      : '';
    return `${proxy.protocol}://${auth}${proxy.host}:${proxy.port}`;
  }

  /**
   * Finds the internal state for a proxy config.
   */
  private findProxyState(proxy: ProxyConfig): ProxyState | undefined {
    return this.proxies.find(
      (p) => p.config.host === proxy.host && p.config.port === proxy.port
    );
  }

  /**
   * Updates the average latency for a proxy.
   */
  private updateLatency(state: ProxyState, latencyMs: number): void {
    if (state.totalRequests === 1) {
      state.avgLatencyMs = latencyMs;
    } else {
      // Exponential moving average
      state.avgLatencyMs = state.avgLatencyMs * 0.8 + latencyMs * 0.2;
    }
  }

  /**
   * Calculates success rate for a proxy.
   */
  private getSuccessRate(state: ProxyState): number {
    if (state.totalRequests === 0) return 1;
    return state.successes / state.totalRequests;
  }

  /**
   * Attempts to recover unhealthy proxies.
   */
  private attemptRecovery(): void {
    for (const proxy of this.proxies) {
      if (!proxy.isHealthy) {
        // Allow recovery if some success or enough time passed
        const successRate = this.getSuccessRate(proxy);
        const timeSinceLastUse = Date.now() - proxy.lastUsedAt;

        // Recover if:
        // 1. Has reasonable success rate historically, OR
        // 2. Haven't been used in 5+ minutes (cooldown)
        if (successRate >= 0.3 || timeSinceLastUse > 5 * 60 * 1000) {
          proxy.isHealthy = true;
          proxy.consecutiveFailures = 0;
        }
      }
    }
  }
}

/**
 * Creates a ProxyManager from environment variables.
 */
export function createProxyManagerFromEnv(env: ProxyManagerEnv): ProxyManager {
  return new ProxyManager(env);
}

/**
 * Creates a proxied fetch function that uses the ProxyManager.
 * Note: This is a placeholder for Cloudflare Workers which don't support
 * native proxy connections. In production, you would use:
 * - Cloudflare Workers Proxy (via a proxy worker)
 * - HTTP CONNECT tunnel service
 * - Third-party proxy service API
 */
export function createProxiedFetch(
  proxyManager: ProxyManager,
  options: {
    /** Timeout in ms */
    timeout?: number;
    /** Retry count on proxy failure */
    retryCount?: number;
  } = {}
): typeof fetch {
  const { timeout = 30000, retryCount = 2 } = options;

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

    let lastError: Error | null = null;
    let attempts = 0;

    while (attempts <= retryCount) {
      const proxy = proxyManager.getProxy(url);
      const startTime = Date.now();

      try {
        // In Cloudflare Workers, we can't use native proxy connections.
        // This is a placeholder that makes the request directly.
        // In production, you would route through a proxy service.

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);

        const response = await fetch(input, {
          ...init,
          signal: controller.signal,
          headers: {
            ...init?.headers,
            // Add proxy identification if needed
            ...(proxy && { 'X-Proxy-Host': `${proxy.host}:${proxy.port}` }),
          },
        });

        clearTimeout(timeoutId);

        const latency = Date.now() - startTime;
        if (proxy) {
          proxyManager.markSuccess(proxy, latency);
        }

        return response;
      } catch (error) {
        const latency = Date.now() - startTime;
        if (proxy) {
          proxyManager.markFailed(proxy, latency);
        }
        lastError = error instanceof Error ? error : new Error(String(error));
        attempts++;
      }
    }

    throw lastError ?? new Error('Proxy request failed');
  };
}
