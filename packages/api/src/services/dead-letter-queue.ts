import type { R2Bucket } from '@cloudflare/workers-types';
import { generateId } from '@synthetica/shared';

export type DeadLetterType =
  | 'webhook_failed'
  | 'processing_failed'
  | 'apify_error';

export interface DeadLetterEntry {
  id: string;
  orgId: string;
  type: DeadLetterType;
  runId?: string;
  error: string;
  payload: unknown;
  retryCount: number;
  createdAt: string;
  lastRetryAt?: string;
}

export interface DeadLetterSummary {
  id: string;
  type: string;
  error: string;
  retryCount: number;
  createdAt: string;
  r2Key: string;
}

export interface DLQStats {
  total: number;
  byType: Record<string, number>;
  oldestEntry: string | null;
}

interface StoredDeadLetterEntry extends DeadLetterEntry {
  status?: 'retrying';
}

const DLQ_PREFIX = 'dlq';
const DEFAULT_LIST_LIMIT = 50;
const MAX_RETRY_COUNT = 3;
const LIST_PAGE_SIZE = 1000;

function buildDlqPrefix(orgId: string, date?: string): string {
  return date
    ? `${DLQ_PREFIX}/${orgId}/${date}/`
    : `${DLQ_PREFIX}/${orgId}/`;
}

function buildDlqKey(orgId: string, createdAt: string, entryId: string): string {
  const date = createdAt.slice(0, 10);
  return `${DLQ_PREFIX}/${orgId}/${date}/${entryId}.json`;
}

function normalizeDeadLetterEntry(entry: DeadLetterEntry): DeadLetterEntry {
  const id = entry.id?.trim() || generateId();
  const createdAt = entry.createdAt || new Date().toISOString();

  return {
    ...entry,
    id,
    createdAt,
    retryCount: Number.isFinite(entry.retryCount) ? entry.retryCount : 0,
  };
}

async function writeStoredEntry(
  r2: R2Bucket,
  key: string,
  entry: StoredDeadLetterEntry
): Promise<void> {
  await r2.put(key, JSON.stringify(entry), {
    httpMetadata: {
      contentType: 'application/json',
    },
  });
}

async function readStoredEntry(
  r2: R2Bucket,
  key: string
): Promise<StoredDeadLetterEntry | null> {
  const object = await r2.get(key);

  if (!object) {
    return null;
  }

  const text = await object.text();
  return JSON.parse(text) as StoredDeadLetterEntry;
}

function toDeadLetterEntry(entry: StoredDeadLetterEntry): DeadLetterEntry {
  return {
    id: entry.id,
    orgId: entry.orgId,
    type: entry.type,
    runId: entry.runId,
    error: entry.error,
    payload: entry.payload,
    retryCount: entry.retryCount,
    createdAt: entry.createdAt,
    lastRetryAt: entry.lastRetryAt,
  };
}

function toSummary(entry: StoredDeadLetterEntry, r2Key: string): DeadLetterSummary {
  return {
    id: entry.id,
    type: entry.type,
    error: entry.error,
    retryCount: entry.retryCount,
    createdAt: entry.createdAt,
    r2Key,
  };
}

async function listAllKeys(r2: R2Bucket, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;

  do {
    const page = await r2.list({
      prefix,
      cursor,
      limit: LIST_PAGE_SIZE,
    });

    for (const object of page.objects) {
      keys.push(object.key);
    }

    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  return keys;
}

export async function writeToDeadLetter(
  r2: R2Bucket,
  entry: DeadLetterEntry
): Promise<string> {
  const normalizedEntry = normalizeDeadLetterEntry(entry);
  const key = buildDlqKey(
    normalizedEntry.orgId,
    normalizedEntry.createdAt,
    normalizedEntry.id
  );

  await writeStoredEntry(r2, key, normalizedEntry);

  return key;
}

export async function listDeadLetterEntries(
  r2: R2Bucket,
  orgId: string,
  options?: { date?: string; limit?: number }
): Promise<DeadLetterSummary[]> {
  const prefix = buildDlqPrefix(orgId, options?.date);
  const limit = options?.limit ?? DEFAULT_LIST_LIMIT;
  const keys = await listAllKeys(r2, prefix);
  const selectedKeys = keys.sort((a, b) => b.localeCompare(a)).slice(0, limit);
  const summaries = await Promise.all(
    selectedKeys.map(async (key) => {
      const entry = await readStoredEntry(r2, key);
      return entry ? toSummary(entry, key) : null;
    })
  );

  return summaries
    .filter((summary): summary is DeadLetterSummary => summary !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getDeadLetterEntry(
  r2: R2Bucket,
  key: string
): Promise<DeadLetterEntry | null> {
  const entry = await readStoredEntry(r2, key);
  return entry ? toDeadLetterEntry(entry) : null;
}

export async function retryDeadLetterEntry(
  r2: R2Bucket,
  key: string
): Promise<DeadLetterEntry | null> {
  const entry = await readStoredEntry(r2, key);

  if (!entry || entry.retryCount >= MAX_RETRY_COUNT) {
    return null;
  }

  const updatedEntry: StoredDeadLetterEntry = {
    ...toDeadLetterEntry(entry),
    retryCount: entry.retryCount + 1,
    lastRetryAt: new Date().toISOString(),
    status: 'retrying',
  };

  await writeStoredEntry(r2, key, updatedEntry);

  return toDeadLetterEntry(updatedEntry);
}

export async function deleteDeadLetterEntry(
  r2: R2Bucket,
  key: string
): Promise<boolean> {
  const existing = await r2.head(key);

  if (!existing) {
    return false;
  }

  await r2.delete(key);
  return true;
}

export async function getDeadLetterStats(
  r2: R2Bucket,
  orgId: string
): Promise<DLQStats> {
  const keys = await listAllKeys(r2, buildDlqPrefix(orgId));
  const byType: Record<string, number> = {};
  let oldestEntry: string | null = null;
  let total = 0;

  for (const key of keys) {
    const entry = await readStoredEntry(r2, key);

    if (!entry) {
      continue;
    }

    total += 1;
    byType[entry.type] = (byType[entry.type] ?? 0) + 1;

    if (!oldestEntry || entry.createdAt < oldestEntry) {
      oldestEntry = entry.createdAt;
    }
  }

  return {
    total,
    byType,
    oldestEntry,
  };
}
