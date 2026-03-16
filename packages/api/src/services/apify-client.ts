const APIFY_API_BASE_URL = 'https://api.apify.com/v2';
const DEFAULT_PAGES_ACTOR_ID = 'apify~facebook-pages-scraper';
const DEFAULT_POSTS_ACTOR_ID = 'apify~facebook-posts-scraper';
const DEFAULT_MAX_COST_PER_RUN = 5;
const DEFAULT_WAIT_TIMEOUT_MS = 5 * 60 * 1000;
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const TERMINAL_RUN_STATUSES = new Set([
  'SUCCEEDED',
  'FAILED',
  'ABORTED',
  'TIMED-OUT',
]);
const TERMINAL_WEBHOOK_EVENTS = [
  'ACTOR.RUN.SUCCEEDED',
  'ACTOR.RUN.FAILED',
  'ACTOR.RUN.ABORTED',
  'ACTOR.RUN.TIMED_OUT',
] as const;

export interface ApifyClientConfig {
  token: string;
  pagesActorId?: string;
  postsActorId?: string;
  webhookUrl?: string;
  maxCostPerRun?: number;
}

export interface ApifyRunResult {
  runId: string;
  datasetId: string;
}

export interface ApifyRunStatus {
  runId: string;
  datasetId: string | null;
  status: string;
  costUsd: number | null;
  itemCount: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  statusMessage: string | null;
  isTerminal: boolean;
}

export interface ApifyPageResult {
  facebookUrl?: string;
  pageUrl?: string;
  pageName?: string;
  title?: string;
  pageId?: string;
  likes?: number | null;
  followers?: number | null;
  email?: string | null;
  website?: string | null;
  websites?: string[];
  phone?: string | null;
  address?: string | null;
  categories?: string[];
  intro?: string | null;
  messenger?: string | null;
  rating?: number | null;
  ratingCount?: number | null;
  profilePictureUrl?: string | null;
  coverPhotoUrl?: string | null;
  [key: string]: unknown;
}

export interface ApifyPostResult {
  facebookUrl?: string;
  url?: string;
  postUrl?: string;
  postId?: string;
  pageName?: string;
  text?: string | null;
  caption?: string | null;
  time?: string | null;
  timestamp?: number | null;
  likes?: number | null;
  reactionsCount?: number | null;
  commentsCount?: number | null;
  sharesCount?: number | null;
  images?: unknown[];
  externalLinks?: string[];
  videoTranscript?: string | null;
  [key: string]: unknown;
}

interface ApifyEnvelope<T> {
  data: T;
}

interface ApifyErrorResponse {
  error?: {
    type?: string;
    message?: string;
  };
}

interface ApifyActorBuild {
  buildNumber?: string | null;
  versionNumber?: string | null;
  tag?: string | null;
}

interface ApifyActorRun {
  id: string;
  status: string;
  statusMessage?: string | null;
  defaultDatasetId?: string | null;
  usageTotalUsd?: number | null;
  usageUsd?: number | null;
  buildNumber?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
}

interface ApifyDataset {
  id: string;
  itemCount?: number | null;
}

interface ApifyWebhookDefinition {
  eventTypes: readonly string[];
  requestUrl: string;
}

export class ApifyClient {
  private readonly token: string;
  private readonly pagesActorId: string;
  private readonly postsActorId: string;
  private readonly webhookUrl?: string;
  private readonly maxCostPerRun: number;
  private readonly buildCache = new Map<string, Promise<string>>();

  constructor(config: ApifyClientConfig) {
    if (!config.token?.trim()) {
      throw new Error('ApifyClient requires a non-empty API token.');
    }

    this.token = config.token.trim();
    this.pagesActorId = config.pagesActorId ?? DEFAULT_PAGES_ACTOR_ID;
    this.postsActorId = config.postsActorId ?? DEFAULT_POSTS_ACTOR_ID;
    this.webhookUrl = config.webhookUrl;
    this.maxCostPerRun = config.maxCostPerRun ?? DEFAULT_MAX_COST_PER_RUN;
  }

  async scrapePageMetadata(urls: string[]): Promise<ApifyRunResult> {
    return this.startActorRun(this.pagesActorId, {
      startUrls: this.toStartUrls(urls),
    });
  }

  async scrapePagePosts(
    urls: string[],
    options: { maxPosts?: number; dateFrom?: string } = {},
  ): Promise<ApifyRunResult> {
    const input: Record<string, unknown> = {
      startUrls: this.toStartUrls(urls),
    };

    if (options.maxPosts !== undefined) {
      input.resultsLimit = options.maxPosts;
    }

    if (options.dateFrom) {
      input.onlyPostsNewerThan = options.dateFrom;
    }

    return this.startActorRun(this.postsActorId, input);
  }

  async getRunStatus(runId: string): Promise<ApifyRunStatus> {
    const run = await this.getRun(runId);
    const itemCount = run.defaultDatasetId
      ? await this.getDatasetItemCount(run.defaultDatasetId)
      : null;

    return {
      runId: run.id,
      datasetId: run.defaultDatasetId ?? null,
      status: run.status,
      costUsd: run.usageTotalUsd ?? run.usageUsd ?? null,
      itemCount,
      startedAt: run.startedAt ?? null,
      finishedAt: run.finishedAt ?? null,
      statusMessage: run.statusMessage ?? null,
      isTerminal: TERMINAL_RUN_STATUSES.has(run.status),
    };
  }

  async getDatasetItems<T>(datasetId: string): Promise<T[]> {
    this.assertNonEmpty(datasetId, 'datasetId');

    return this.request<T[]>(
      `/datasets/${encodeURIComponent(datasetId)}/items?format=json&clean=1`,
      {
        method: 'GET',
      },
    );
  }

  async waitForRun(
    runId: string,
    timeoutMs = DEFAULT_WAIT_TIMEOUT_MS,
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  ): Promise<ApifyRunStatus> {
    this.assertNonEmpty(runId, 'runId');

    if (timeoutMs <= 0) {
      throw new Error('timeoutMs must be greater than 0.');
    }

    if (pollIntervalMs <= 0) {
      throw new Error('pollIntervalMs must be greater than 0.');
    }

    const deadline = Date.now() + timeoutMs;

    while (true) {
      const status = await this.getRunStatus(runId);
      if (status.isTerminal) {
        return status;
      }

      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for Apify run ${runId} after ${timeoutMs} ms.`);
      }

      await this.sleep(Math.min(pollIntervalMs, Math.max(deadline - Date.now(), 0)));
    }
  }

  static async validateWebhookSignature(
    body: string,
    signature: string,
    secret: string,
  ): Promise<boolean> {
    if (!body || !signature || !secret) {
      return false;
    }

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      {
        name: 'HMAC',
        hash: 'SHA-256',
      },
      false,
      ['sign'],
    );
    const digest = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(body),
    );
    const digestBytes = new Uint8Array(digest);
    const expectedHex = ApifyClient.bytesToHex(digestBytes);
    const expectedBase64 = ApifyClient.bytesToBase64(digestBytes);
    const expectedBase64Url = expectedBase64
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/u, '');
    const normalizedSignature = signature.trim().replace(/^sha256=/iu, '');

    return (
      ApifyClient.constantTimeEqual(normalizedSignature, expectedHex)
      || ApifyClient.constantTimeEqual(normalizedSignature, expectedBase64)
      || ApifyClient.constantTimeEqual(normalizedSignature, expectedBase64Url)
    );
  }

  private async startActorRun(
    actorId: string,
    input: Record<string, unknown>,
  ): Promise<ApifyRunResult> {
    const build = await this.getPinnedBuild(actorId);
    const query = new URLSearchParams({
      build,
      maxTotalChargeUsd: String(this.maxCostPerRun),
      restartOnError: '0',
    });

    if (this.webhookUrl) {
      query.set(
        'webhooks',
        this.encodeWebhooks([
          {
            eventTypes: TERMINAL_WEBHOOK_EVENTS,
            requestUrl: this.webhookUrl,
          },
        ]),
      );
    }

    const response = await this.request<ApifyEnvelope<ApifyActorRun>>(
      `/acts/${encodeURIComponent(actorId)}/runs?${query.toString()}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      },
    );
    const run = response.data;

    if (!run.id || !run.defaultDatasetId) {
      throw new Error(`Apify actor ${actorId} started, but the response did not include run or dataset IDs.`);
    }

    return {
      runId: run.id,
      datasetId: run.defaultDatasetId,
    };
  }

  private async getRun(runId: string): Promise<ApifyActorRun> {
    this.assertNonEmpty(runId, 'runId');

    const response = await this.request<ApifyEnvelope<ApifyActorRun>>(
      `/actor-runs/${encodeURIComponent(runId)}`,
      {
        method: 'GET',
      },
    );

    return response.data;
  }

  private async getDatasetItemCount(datasetId: string): Promise<number | null> {
    const response = await this.request<ApifyEnvelope<ApifyDataset>>(
      `/datasets/${encodeURIComponent(datasetId)}`,
      {
        method: 'GET',
      },
    );

    return response.data.itemCount ?? null;
  }

  private async getPinnedBuild(actorId: string): Promise<string> {
    const cachedBuild = this.buildCache.get(actorId);
    if (cachedBuild) {
      return cachedBuild;
    }

    const buildPromise = this.request<ApifyEnvelope<ApifyActorBuild>>(
      `/acts/${encodeURIComponent(actorId)}/builds/default`,
      {
        method: 'GET',
      },
    ).then(({ data }) => {
      const pinnedBuild = data.buildNumber ?? data.versionNumber ?? data.tag;

      if (!pinnedBuild) {
        throw new Error(`Could not resolve a pinned build for Apify actor ${actorId}.`);
      }

      return pinnedBuild;
    });

    this.buildCache.set(actorId, buildPromise);

    try {
      return await buildPromise;
    } catch (error) {
      this.buildCache.delete(actorId);
      throw error;
    }
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const url = new URL(path, APIFY_API_BASE_URL);
    const response = await fetch(url.toString(), {
      ...init,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.token}`,
        ...init.headers,
      },
    });

    if (!response.ok) {
      const responseText = await response.text();
      let errorMessage = responseText;

      if (responseText) {
        try {
          const parsed = JSON.parse(responseText) as ApifyErrorResponse;
          errorMessage = parsed.error?.message ?? responseText;
        } catch {
          errorMessage = responseText;
        }
      } else {
        errorMessage = 'No response body returned.';
      }

      throw new Error(
        `Apify API request failed (${init.method ?? 'GET'} ${url.pathname}${url.search}): ${response.status} ${response.statusText} - ${errorMessage}`,
      );
    }

    return response.json() as Promise<T>;
  }

  private toStartUrls(urls: string[]): Array<{ url: string }> {
    const normalizedUrls = urls
      .map((url) => url.trim())
      .filter((url) => url.length > 0);

    if (normalizedUrls.length === 0) {
      throw new Error('At least one Facebook URL is required.');
    }

    return normalizedUrls.map((url) => ({ url }));
  }

  private encodeWebhooks(webhooks: ApifyWebhookDefinition[]): string {
    return btoa(JSON.stringify(webhooks));
  }

  private assertNonEmpty(value: string, fieldName: string): void {
    if (!value?.trim()) {
      throw new Error(`${fieldName} must be a non-empty string.`);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  private static bytesToHex(bytes: Uint8Array): string {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  private static bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary);
  }

  private static constantTimeEqual(left: string, right: string): boolean {
    const leftBytes = new TextEncoder().encode(left);
    const rightBytes = new TextEncoder().encode(right);

    if (leftBytes.length !== rightBytes.length) {
      return false;
    }

    let mismatch = 0;
    for (let index = 0; index < leftBytes.length; index += 1) {
      const leftByte = leftBytes[index];
      const rightByte = rightBytes[index];

      if (leftByte === undefined || rightByte === undefined) {
        return false;
      }

      mismatch |= leftByte ^ rightByte;
    }

    return mismatch === 0;
  }
}
