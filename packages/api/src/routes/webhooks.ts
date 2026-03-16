import { neon } from '@neondatabase/serverless';
import { Hono } from 'hono';
import type { HonoEnv } from '../types.js';

declare module '../types.js' {
  interface Env {
    APIFY_WEBHOOK_SECRET?: string;
    APIFY_TOKEN?: string;
  }
}

const app = new Hono<HonoEnv>();

export const APIFY_WEBHOOK_STAGING_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS apify_webhook_staging (
    id TEXT PRIMARY KEY,
    org_id TEXT,
    run_id TEXT NOT NULL UNIQUE,
    dataset_id TEXT NOT NULL,
    payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`;

interface ApifyWebhookResource {
  id: string;
  actId: string;
  status: string;
  defaultDatasetId: string;
  usageTotalUsd: number;
  chargedEventCounts: Record<string, number>;
}

interface ApifyWebhookPayload {
  resource: ApifyWebhookResource;
  eventType: string;
  createdAt: string;
}

interface ApifyWebhookStagingRecord {
  id: string;
  orgId: string | null;
  runId: string;
  datasetId: string;
  payload: unknown;
  status: string;
  createdAt: string;
}

function getNeonUrl(env: HonoEnv['Bindings']): string {
  return env.NEON_DATABASE_URL || env.NEON_URL || '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNumberRecord(value: unknown): value is Record<string, number> {
  if (!isRecord(value)) {
    return false;
  }

  return Object.values(value).every((entry) => isFiniteNumber(entry));
}

function isApifyWebhookResource(value: unknown): value is ApifyWebhookResource {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isNonEmptyString(value['id']) &&
    isNonEmptyString(value['actId']) &&
    isNonEmptyString(value['status']) &&
    isNonEmptyString(value['defaultDatasetId']) &&
    isFiniteNumber(value['usageTotalUsd']) &&
    isNumberRecord(value['chargedEventCounts'])
  );
}

function isApifyWebhookPayload(value: unknown): value is ApifyWebhookPayload {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isApifyWebhookResource(value['resource']) &&
    isNonEmptyString(value['eventType']) &&
    isNonEmptyString(value['createdAt'])
  );
}

function extractOrgId(value: Record<string, unknown>): string | null {
  const directOrgId = value['orgId'];
  if (isNonEmptyString(directOrgId)) {
    return directOrgId.trim();
  }

  const snakeCaseOrgId = value['org_id'];
  if (isNonEmptyString(snakeCaseOrgId)) {
    return snakeCaseOrgId.trim();
  }

  return null;
}

function parseStoredPayload(value: unknown): unknown {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }

  return value;
}

function mapStagingRecord(row: Record<string, unknown>): ApifyWebhookStagingRecord {
  return {
    id: String(row['id']),
    orgId: row['org_id'] === null || row['org_id'] === undefined ? null : String(row['org_id']),
    runId: String(row['run_id']),
    datasetId: String(row['dataset_id']),
    payload: parseStoredPayload(row['payload']),
    status: String(row['status']),
    createdAt: String(row['created_at']),
  };
}

app.post('/apify/:webhookSecret', async (c) => {
  const webhookSecret = c.req.param('webhookSecret');
  if (!c.env.APIFY_WEBHOOK_SECRET || webhookSecret !== c.env.APIFY_WEBHOOK_SECRET) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json<unknown>();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (!isApifyWebhookPayload(rawBody)) {
    return c.json({ error: 'Invalid Apify webhook payload' }, 400);
  }

  if (rawBody.resource.status !== 'SUCCEEDED') {
    console.warn('[apify-webhooks] Ignoring non-succeeded run', {
      runId: rawBody.resource.id,
      status: rawBody.resource.status,
      eventType: rawBody.eventType,
    });

    return c.json({
      success: true,
      acknowledged: true,
      processed: false,
      reason: `Run status ${rawBody.resource.status} does not require staging`,
    });
  }

  const neonUrl = getNeonUrl(c.env);
  if (!neonUrl) {
    return c.json({ error: 'NEON_DATABASE_URL is not configured' }, 500);
  }

  const sql = neon(neonUrl);
  const bodyRecord = rawBody as unknown as Record<string, unknown>;
  const orgId = extractOrgId(bodyRecord);
  const stagingId = crypto.randomUUID();
  const createdAt = rawBody.createdAt;

  try {
    await sql(APIFY_WEBHOOK_STAGING_TABLE_SQL);
    await sql(
      `
        INSERT INTO apify_webhook_staging (
          id,
          org_id,
          run_id,
          dataset_id,
          payload,
          status,
          created_at
        )
        VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::timestamptz)
        ON CONFLICT (run_id) DO UPDATE
        SET
          dataset_id = EXCLUDED.dataset_id,
          payload = EXCLUDED.payload,
          created_at = EXCLUDED.created_at
      `,
      [
        stagingId,
        orgId,
        rawBody.resource.id,
        rawBody.resource.defaultDatasetId,
        JSON.stringify(rawBody),
        'pending',
        createdAt,
      ]
    );

    return c.json({
      success: true,
      acknowledged: true,
      processed: false,
      runId: rawBody.resource.id,
      status: 'pending',
    });
  } catch (error) {
    console.error('[apify-webhooks] Failed to stage webhook payload', error);
    return c.json({ error: 'Failed to stage Apify webhook payload' }, 500);
  }
});

app.get('/apify/status/:runId', async (c) => {
  const runId = c.req.param('runId');
  if (!isNonEmptyString(runId)) {
    return c.json({ error: 'runId is required' }, 400);
  }

  const neonUrl = getNeonUrl(c.env);
  if (!neonUrl) {
    return c.json({ error: 'NEON_DATABASE_URL is not configured' }, 500);
  }

  const sql = neon(neonUrl);

  try {
    await sql(APIFY_WEBHOOK_STAGING_TABLE_SQL);
    const rows = await sql(
      `
        SELECT
          id,
          org_id,
          run_id,
          dataset_id,
          payload,
          status,
          created_at
        FROM apify_webhook_staging
        WHERE run_id = $1
        LIMIT 1
      `,
      [runId]
    );

    if (rows.length === 0) {
      return c.json({ error: 'Webhook staging record not found' }, 404);
    }

    return c.json({
      success: true,
      data: mapStagingRecord(rows[0] as Record<string, unknown>),
    });
  } catch (error) {
    console.error('[apify-webhooks] Failed to fetch staging status', error);
    return c.json({ error: 'Failed to fetch webhook staging status' }, 500);
  }
});

export default app;
