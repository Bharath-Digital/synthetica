import type { D1Database } from '@cloudflare/workers-types';
import type { Organization, Brand, StrategySession } from '@synthetica/shared';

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
