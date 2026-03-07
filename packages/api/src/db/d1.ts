import type { D1Database } from '@cloudflare/workers-types';
import type {
  Organization,
  Brand,
  StrategySession,
  CISESource,
  CISEExtraction,
  CISEPackData,
} from '@synthetica/shared';
import { generateId } from '@synthetica/shared';

export type CISEPackStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface CISEPackRecord {
  id: string;
  orgId: string;
  brandId: string;
  category: string;
  geo: string;
  status: CISEPackStatus;
  requestedSources: string[];
  sourceCounts: Record<string, number>;
  sourcesCount: number;
  packData: CISEPackData;
  builtAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  error: string | null;
}

export interface UpdateCISEPackInput {
  status?: CISEPackStatus;
  requestedSources?: string[];
  sourceCounts?: Record<string, number>;
  sourcesCount?: number;
  packData?: CISEPackData;
  builtAt?: string | null;
  expiresAt?: string | null;
  completedAt?: string | null;
  error?: string | null;
}

export interface ListCISESourcesFilter {
  orgId: string;
  category?: string;
  platform?: string;
  sourceType?: CISESource['sourceType'];
  page?: number;
  pageSize?: number;
}

type D1BindValue = string | number | null;

function getEmptyCISEPackData(): CISEPackData {
  return {
    painPoints: [],
    desires: [],
    objections: [],
    triggers: [],
    languagePatterns: [],
    competitors: [],
  };
}

function parseJsonValue<T>(value: string | null | undefined, fallback: T): T {
  if (!value) {
    return fallback;
  }

  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

interface CISEPackRow {
  id: string;
  org_id: string;
  brand_id: string;
  category: string;
  geo: string;
  status: string;
  requested_sources: string | null;
  source_counts: string | null;
  sources_count: number | null;
  pack_data: string | null;
  built_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  error: string | null;
}

function mapCISEPackRow(row: CISEPackRow): CISEPackRecord {
  return {
    id: row.id,
    orgId: row.org_id,
    brandId: row.brand_id,
    category: row.category,
    geo: row.geo,
    status: row.status as CISEPackStatus,
    requestedSources: parseJsonValue(row.requested_sources, [] as string[]),
    sourceCounts: parseJsonValue(row.source_counts, {} as Record<string, number>),
    sourcesCount: row.sources_count ?? 0,
    packData: parseJsonValue(row.pack_data, getEmptyCISEPackData()),
    builtAt: row.built_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    error: row.error,
  };
}

interface CISESourceRow {
  id: string;
  pack_id: string;
  category: string;
  source_type: string;
  platform: string | null;
  raw_text: string | null;
  url: string | null;
  scraped_at: string;
  language: string;
  created_at: string;
}

function mapCISESourceRow(row: CISESourceRow): CISESource {
  return {
    id: row.id,
    category: row.category,
    sourceType: row.source_type as CISESource['sourceType'],
    platform: row.platform ?? undefined,
    rawText: row.raw_text ?? undefined,
    url: row.url ?? undefined,
    scrapedAt: row.scraped_at,
    language: row.language,
  };
}

interface CISEExtractionRow {
  id: string;
  pack_id: string;
  source_id: string;
  extraction_type: string;
  data: string;
  model_used: string | null;
  confidence: number | null;
  created_at: string;
}

function mapCISEExtractionRow(row: CISEExtractionRow): CISEExtraction {
  return {
    id: row.id,
    sourceId: row.source_id,
    extractionType: row.extraction_type as CISEExtraction['extractionType'],
    data: parseJsonValue(row.data, {} as Record<string, unknown>),
    modelUsed: row.model_used ?? undefined,
    confidence: row.confidence ?? undefined,
    createdAt: row.created_at,
  };
}

// ============================================
// Organizations
// ============================================

export async function getOrganizationById(
  db: D1Database,
  id: string
): Promise<Organization | null> {
  const result = await db
    .prepare('SELECT * FROM organizations WHERE id = ?')
    .bind(id)
    .first<{
      id: string;
      name: string;
      plan: string;
      session_credits: number;
      meta_api_token: string | null;
      created_at: string;
      updated_at: string;
    }>();

  if (!result) return null;

  return {
    id: result.id,
    name: result.name,
    plan: result.plan as Organization['plan'],
    sessionCredits: result.session_credits,
    metaApiToken: result.meta_api_token ?? undefined,
    createdAt: result.created_at,
    updatedAt: result.updated_at,
  };
}

export async function createOrganization(
  db: D1Database,
  org: Organization
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO organizations (id, name, plan, session_credits, meta_api_token, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      org.id,
      org.name,
      org.plan,
      org.sessionCredits,
      org.metaApiToken,
      org.createdAt,
      org.updatedAt
    )
    .run();
}

export async function updateOrganizationCredits(
  db: D1Database,
  id: string,
  credits: number
): Promise<void> {
  await db
    .prepare(
      `UPDATE organizations SET session_credits = ?, updated_at = ? WHERE id = ?`
    )
    .bind(credits, new Date().toISOString(), id)
    .run();
}

// ============================================
// Brands
// ============================================

export async function getBrandsByOrgId(
  db: D1Database,
  orgId: string
): Promise<Brand[]> {
  const results = await db
    .prepare('SELECT * FROM brands WHERE org_id = ? ORDER BY created_at DESC')
    .bind(orgId)
    .all<{
      id: string;
      org_id: string;
      name: string;
      category: string;
      target_geo: string;
      meta_ad_account_id: string | null;
      cise_pack_id: string | null;
      created_at: string;
    }>();

  return results.results.map((row) => ({
    id: row.id,
    orgId: row.org_id,
    name: row.name,
    category: row.category,
    targetGeo: JSON.parse(row.target_geo || '[]') as string[],
    metaAdAccountId: row.meta_ad_account_id ?? undefined,
    cisePackId: row.cise_pack_id ?? undefined,
    createdAt: row.created_at,
  }));
}

export async function getBrandById(
  db: D1Database,
  id: string
): Promise<Brand | null> {
  const result = await db
    .prepare('SELECT * FROM brands WHERE id = ?')
    .bind(id)
    .first<{
      id: string;
      org_id: string;
      name: string;
      category: string;
      target_geo: string;
      meta_ad_account_id: string | null;
      cise_pack_id: string | null;
      created_at: string;
    }>();

  if (!result) return null;

  return {
    id: result.id,
    orgId: result.org_id,
    name: result.name,
    category: result.category,
    targetGeo: JSON.parse(result.target_geo || '[]') as string[],
    metaAdAccountId: result.meta_ad_account_id ?? undefined,
    cisePackId: result.cise_pack_id ?? undefined,
    createdAt: result.created_at,
  };
}

export async function createBrand(db: D1Database, brand: Brand): Promise<void> {
  await db
    .prepare(
      `INSERT INTO brands (id, org_id, name, category, target_geo, meta_ad_account_id, cise_pack_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      brand.id,
      brand.orgId,
      brand.name,
      brand.category,
      JSON.stringify(brand.targetGeo),
      brand.metaAdAccountId,
      brand.cisePackId,
      brand.createdAt
    )
    .run();
}

export async function updateBrandCISEPack(
  db: D1Database,
  brandId: string,
  cisePackId: string
): Promise<void> {
  await db
    .prepare('UPDATE brands SET cise_pack_id = ? WHERE id = ?')
    .bind(cisePackId, brandId)
    .run();
}

export async function updateBrandMetaAccount(
  db: D1Database,
  brandId: string,
  metaAdAccountId: string
): Promise<void> {
  await db
    .prepare('UPDATE brands SET meta_ad_account_id = ? WHERE id = ?')
    .bind(metaAdAccountId, brandId)
    .run();
}

// ============================================
// CISE Packs
// ============================================

export async function createCISEPack(
  db: D1Database,
  pack: CISEPackRecord
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO cise_packs (
        id, org_id, brand_id, category, geo, status, requested_sources,
        source_counts, sources_count, pack_data, built_at, expires_at,
        created_at, updated_at, completed_at, error
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      pack.id,
      pack.orgId,
      pack.brandId,
      pack.category,
      pack.geo,
      pack.status,
      JSON.stringify(pack.requestedSources),
      JSON.stringify(pack.sourceCounts),
      pack.sourcesCount,
      JSON.stringify(pack.packData),
      pack.builtAt,
      pack.expiresAt,
      pack.createdAt,
      pack.updatedAt,
      pack.completedAt,
      pack.error
    )
    .run();
}

export async function getCISEPackById(
  db: D1Database,
  id: string
): Promise<CISEPackRecord | null> {
  const result = await db
    .prepare('SELECT * FROM cise_packs WHERE id = ?')
    .bind(id)
    .first<CISEPackRow>();

  if (!result) {
    return null;
  }

  return mapCISEPackRow(result);
}

export async function getCISEPacksByOrgId(
  db: D1Database,
  orgId: string,
  options?: {
    page?: number;
    pageSize?: number;
    status?: CISEPackStatus;
  }
): Promise<{ packs: CISEPackRecord[]; total: number }> {
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, options?.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const conditions: string[] = ['org_id = ?'];
  const values: D1BindValue[] = [orgId];

  if (options?.status) {
    conditions.push('status = ?');
    values.push(options.status);
  }

  const whereClause = conditions.join(' AND ');

  const countResult = await db
    .prepare(`SELECT COUNT(*) as count FROM cise_packs WHERE ${whereClause}`)
    .bind(...values)
    .first<{ count: number }>();

  const results = await db
    .prepare(
      `SELECT * FROM cise_packs
       WHERE ${whereClause}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`
    )
    .bind(...values, pageSize, offset)
    .all<CISEPackRow>();

  return {
    packs: results.results.map(mapCISEPackRow),
    total: countResult?.count ?? 0,
  };
}

export async function getLatestCISEPackByCategoryGeo(
  db: D1Database,
  orgId: string,
  category: string,
  geo: string
): Promise<CISEPackRecord | null> {
  const result = await db
    .prepare(
      `SELECT * FROM cise_packs
       WHERE org_id = ? AND category = ? AND geo = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .bind(orgId, category, geo)
    .first<CISEPackRow>();

  if (!result) {
    return null;
  }

  return mapCISEPackRow(result);
}

export async function updateCISEPack(
  db: D1Database,
  id: string,
  updates: UpdateCISEPackInput
): Promise<void> {
  const setClauses: string[] = ['updated_at = ?'];
  const values: D1BindValue[] = [new Date().toISOString()];

  if (updates.status !== undefined) {
    setClauses.push('status = ?');
    values.push(updates.status);
  }

  if (updates.requestedSources !== undefined) {
    setClauses.push('requested_sources = ?');
    values.push(JSON.stringify(updates.requestedSources));
  }

  if (updates.sourceCounts !== undefined) {
    setClauses.push('source_counts = ?');
    values.push(JSON.stringify(updates.sourceCounts));
  }

  if (updates.sourcesCount !== undefined) {
    setClauses.push('sources_count = ?');
    values.push(updates.sourcesCount);
  }

  if (updates.packData !== undefined) {
    setClauses.push('pack_data = ?');
    values.push(JSON.stringify(updates.packData));
  }

  if (updates.builtAt !== undefined) {
    setClauses.push('built_at = ?');
    values.push(updates.builtAt);
  }

  if (updates.expiresAt !== undefined) {
    setClauses.push('expires_at = ?');
    values.push(updates.expiresAt);
  }

  if (updates.completedAt !== undefined) {
    setClauses.push('completed_at = ?');
    values.push(updates.completedAt);
  }

  if (updates.error !== undefined) {
    setClauses.push('error = ?');
    values.push(updates.error);
  }

  values.push(id);

  await db
    .prepare(`UPDATE cise_packs SET ${setClauses.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();
}

// ============================================
// CISE Sources
// ============================================

export async function insertCISESources(
  db: D1Database,
  packId: string,
  sources: Array<CISESource | Omit<CISESource, 'id'>>
): Promise<CISESource[]> {
  if (sources.length === 0) {
    return [];
  }

  const records = sources.map((source) => ({
    id: 'id' in source && source.id ? source.id : generateId(),
    category: source.category,
    sourceType: source.sourceType,
    platform: source.platform ?? null,
    rawText: source.rawText ?? null,
    url: source.url ?? null,
    scrapedAt: source.scrapedAt,
    language: source.language,
  }));

  await db.batch(
    records.map((source) =>
      db
        .prepare(
          `INSERT INTO cise_sources (
            id, pack_id, category, source_type, platform, raw_text, url, scraped_at, language, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          source.id,
          packId,
          source.category,
          source.sourceType,
          source.platform,
          source.rawText,
          source.url,
          source.scrapedAt,
          source.language,
          new Date().toISOString()
        )
    )
  );

  return records.map((source) => ({
    id: source.id,
    category: source.category,
    sourceType: source.sourceType,
    platform: source.platform ?? undefined,
    rawText: source.rawText ?? undefined,
    url: source.url ?? undefined,
    scrapedAt: source.scrapedAt,
    language: source.language,
  }));
}

export async function getCISESourcesByPackId(
  db: D1Database,
  packId: string
): Promise<CISESource[]> {
  const results = await db
    .prepare('SELECT * FROM cise_sources WHERE pack_id = ? ORDER BY scraped_at DESC')
    .bind(packId)
    .all<CISESourceRow>();

  return results.results.map(mapCISESourceRow);
}

export async function listCISESources(
  db: D1Database,
  filter: ListCISESourcesFilter
): Promise<{ sources: CISESource[]; total: number }> {
  const conditions: string[] = ['p.org_id = ?'];
  const values: D1BindValue[] = [filter.orgId];

  if (filter.category) {
    conditions.push('s.category = ?');
    values.push(filter.category);
  }

  if (filter.platform) {
    conditions.push('s.platform = ?');
    values.push(filter.platform);
  }

  if (filter.sourceType) {
    conditions.push('s.source_type = ?');
    values.push(filter.sourceType);
  }

  const whereClause = conditions.join(' AND ');
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.max(1, filter.pageSize ?? 20);
  const offset = (page - 1) * pageSize;

  const countResult = await db
    .prepare(
      `SELECT COUNT(*) as count
       FROM cise_sources s
       INNER JOIN cise_packs p ON p.id = s.pack_id
       WHERE ${whereClause}`
    )
    .bind(...values)
    .first<{ count: number }>();

  const results = await db
    .prepare(
      `SELECT s.*
       FROM cise_sources s
       INNER JOIN cise_packs p ON p.id = s.pack_id
       WHERE ${whereClause}
       ORDER BY s.scraped_at DESC
       LIMIT ? OFFSET ?`
    )
    .bind(...values, pageSize, offset)
    .all<CISESourceRow>();

  return {
    sources: results.results.map(mapCISESourceRow),
    total: countResult?.count ?? 0,
  };
}

// ============================================
// CISE Extractions
// ============================================

export async function insertCISEExtractions(
  db: D1Database,
  packId: string,
  extractions: Array<CISEExtraction | Omit<CISEExtraction, 'id'>>
): Promise<CISEExtraction[]> {
  if (extractions.length === 0) {
    return [];
  }

  const records = extractions.map((extraction) => ({
    id: 'id' in extraction && extraction.id ? extraction.id : generateId(),
    sourceId: extraction.sourceId,
    extractionType: extraction.extractionType,
    data: extraction.data,
    modelUsed: extraction.modelUsed ?? null,
    confidence: extraction.confidence ?? null,
    createdAt: extraction.createdAt,
  }));

  await db.batch(
    records.map((extraction) =>
      db
        .prepare(
          `INSERT INTO cise_extractions (
            id, pack_id, source_id, extraction_type, data, model_used, confidence, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          extraction.id,
          packId,
          extraction.sourceId,
          extraction.extractionType,
          JSON.stringify(extraction.data),
          extraction.modelUsed,
          extraction.confidence,
          extraction.createdAt
        )
    )
  );

  return records.map((extraction) => ({
    id: extraction.id,
    sourceId: extraction.sourceId,
    extractionType: extraction.extractionType,
    data: extraction.data,
    modelUsed: extraction.modelUsed ?? undefined,
    confidence: extraction.confidence ?? undefined,
    createdAt: extraction.createdAt,
  }));
}

export async function getCISEExtractionsBySourceId(
  db: D1Database,
  sourceId: string
): Promise<CISEExtraction[]> {
  const results = await db
    .prepare(
      `SELECT * FROM cise_extractions
       WHERE source_id = ?
       ORDER BY created_at DESC`
    )
    .bind(sourceId)
    .all<CISEExtractionRow>();

  return results.results.map(mapCISEExtractionRow);
}

export async function getCISEExtractionsByPackId(
  db: D1Database,
  packId: string
): Promise<CISEExtraction[]> {
  const results = await db
    .prepare(
      `SELECT * FROM cise_extractions
       WHERE pack_id = ?
       ORDER BY created_at DESC`
    )
    .bind(packId)
    .all<CISEExtractionRow>();

  return results.results.map(mapCISEExtractionRow);
}

// ============================================
// Strategy Sessions
// ============================================

export async function getStrategySessionsByBrandId(
  db: D1Database,
  brandId: string
): Promise<StrategySession[]> {
  const results = await db
    .prepare(
      'SELECT * FROM strategy_sessions WHERE brand_id = ? ORDER BY created_at DESC'
    )
    .bind(brandId)
    .all<{
      id: string;
      brand_id: string;
      type: string;
      status: string;
      theme: string | null;
      angles_count: number;
      formats: string;
      personas_count: number;
      jury_size: number;
      llm_cost_usd: number;
      created_at: string;
      completed_at: string | null;
    }>();

  return results.results.map((row) => ({
    id: row.id,
    brandId: row.brand_id,
    type: row.type as StrategySession['type'],
    status: row.status as StrategySession['status'],
    theme: row.theme ?? undefined,
    anglesCount: row.angles_count,
    formats: JSON.parse(row.formats || '[]') as string[],
    personasCount: row.personas_count,
    jurySize: row.jury_size,
    llmCostUsd: row.llm_cost_usd,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? undefined,
  }));
}

export async function getStrategySessionById(
  db: D1Database,
  id: string
): Promise<StrategySession | null> {
  const result = await db
    .prepare('SELECT * FROM strategy_sessions WHERE id = ?')
    .bind(id)
    .first<{
      id: string;
      brand_id: string;
      type: string;
      status: string;
      theme: string | null;
      angles_count: number;
      formats: string;
      personas_count: number;
      jury_size: number;
      llm_cost_usd: number;
      created_at: string;
      completed_at: string | null;
    }>();

  if (!result) return null;

  return {
    id: result.id,
    brandId: result.brand_id,
    type: result.type as StrategySession['type'],
    status: result.status as StrategySession['status'],
    theme: result.theme ?? undefined,
    anglesCount: result.angles_count,
    formats: JSON.parse(result.formats || '[]') as string[],
    personasCount: result.personas_count,
    jurySize: result.jury_size,
    llmCostUsd: result.llm_cost_usd,
    createdAt: result.created_at,
    completedAt: result.completed_at ?? undefined,
  };
}

export async function createStrategySession(
  db: D1Database,
  session: StrategySession
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO strategy_sessions (id, brand_id, type, status, theme, angles_count, formats, personas_count, jury_size, llm_cost_usd, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      session.id,
      session.brandId,
      session.type,
      session.status,
      session.theme,
      session.anglesCount,
      JSON.stringify(session.formats),
      session.personasCount,
      session.jurySize,
      session.llmCostUsd,
      session.createdAt,
      session.completedAt
    )
    .run();
}

export async function updateStrategySessionStatus(
  db: D1Database,
  id: string,
  status: StrategySession['status'],
  updates?: Partial<{
    anglesCount: number;
    personasCount: number;
    llmCostUsd: number;
    completedAt: string;
  }>
): Promise<void> {
  const setClauses = ['status = ?'];
  const values: (string | number)[] = [status];

  if (updates?.anglesCount !== undefined) {
    setClauses.push('angles_count = ?');
    values.push(updates.anglesCount);
  }
  if (updates?.personasCount !== undefined) {
    setClauses.push('personas_count = ?');
    values.push(updates.personasCount);
  }
  if (updates?.llmCostUsd !== undefined) {
    setClauses.push('llm_cost_usd = ?');
    values.push(updates.llmCostUsd);
  }
  if (updates?.completedAt !== undefined) {
    setClauses.push('completed_at = ?');
    values.push(updates.completedAt);
  }

  values.push(id);

  await db
    .prepare(`UPDATE strategy_sessions SET ${setClauses.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();
}
