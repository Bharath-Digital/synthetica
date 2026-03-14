import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('/tmp/node_modules/pg') as {
  Client: new (config: { connectionString: string; ssl: { rejectUnauthorized: boolean } }) => {
    connect(): Promise<void>;
    end(): Promise<void>;
    query<T extends Record<string, unknown> = Record<string, unknown>>(
      text: string,
      values?: unknown[]
    ): Promise<{ rows: T[]; rowCount: number }>;
  };
};

const ROOT_DIR = process.cwd();
const CONNECTION_STRING =
  process.env.VIRAL_ANALYTICS_TEST_DATABASE_URL ??
  'postgresql://postgres:xOIqQqgVQriiseftXOjKzkdqsWgkNXVv@crossover.proxy.rlwy.net:44215/railway';
const ROUTE_FILE = path.join(ROOT_DIR, 'packages/api/src/routes/organic-viral.ts');
const AUTH_FILE = path.join(ROOT_DIR, 'packages/api/src/middleware/auth.ts');
const SHARED_TYPES_FILE = path.join(ROOT_DIR, 'packages/shared/src/types.ts');
const DASHBOARD_API_FILE = path.join(ROOT_DIR, 'packages/dashboard/src/lib/organic-viral-api.ts');
const DASHBOARD_PAGE_FILE = path.join(
  ROOT_DIR,
  'packages/dashboard/src/app/dashboard/organic-viral/page.tsx'
);
const DASHBOARD_PAGE_DETAIL_FILE = path.join(
  ROOT_DIR,
  'packages/dashboard/src/app/dashboard/organic-viral/page-detail/page.tsx'
);

const EXPECTED_ROUTE_COUNT = 28;
const EXPECTED_ANALYTICS_ENDPOINTS = [
  { method: 'post', path: '/posts/:id/dna' },
  { method: 'post', path: '/posts/:id/velocity' },
  { method: 'get', path: '/posts/:id/contagion' },
  { method: 'post', path: '/posts/:id/sound-genome' },
  { method: 'get', path: '/posts/:id/decay' },
  { method: 'post', path: '/posts/:id/sentiment' },
  { method: 'post', path: '/posts/:id/hook-pattern' },
  { method: 'get', path: '/posts/:id/geo-arbitrage' },
  { method: 'get', path: '/hashtags/velocity' },
  { method: 'get', path: '/timing/optimal' },
] as const;

const EXPECTED_TABLE_COLUMNS: Record<string, string[]> = {
  viral_dna: [
    'id',
    'post_id',
    'primary_emotion',
    'hook_style',
    'payoff_style',
    'story_arc',
    'cta_style',
    'novelty_score',
    'retention_score',
    'metadata',
    'created_at',
    'updated_at',
  ],
  velocity_snapshots: [
    'id',
    'post_id',
    'snapshot_at',
    'minutes_since_publish',
    'views_count',
    'likes_count',
    'comments_count',
    'shares_count',
    'saves_count',
    'velocity_score',
    'created_at',
  ],
  sound_genome: [
    'id',
    'post_id',
    'sound_name',
    'sound_creator',
    'sound_url',
    'sound_type',
    'bpm',
    'duration_sec',
    'is_original_audio',
    'usage_count',
    'metadata',
    'created_at',
    'updated_at',
  ],
  engagement_snapshots: [
    'id',
    'post_id',
    'snapshot_at',
    'reactions_count',
    'comments_count',
    'shares_count',
    'saves_count',
    'views_count',
    'engagement_rate',
    'created_at',
  ],
  comment_sentiment: [
    'id',
    'post_id',
    'positive_ratio',
    'neutral_ratio',
    'negative_ratio',
    'sentiment_score',
    'sample_size',
    'top_positive_themes',
    'top_negative_themes',
    'created_at',
    'updated_at',
  ],
  hook_patterns: [
    'id',
    'post_id',
    'pattern_type',
    'hook_text',
    'hook_start_ms',
    'hook_duration_ms',
    'visual_device',
    'strength_score',
    'created_at',
    'updated_at',
  ],
  geo_arbitrage: [
    'id',
    'post_id',
    'region_code',
    'region_name',
    'language_code',
    'engagement_lift',
    'cpm_efficiency',
    'demand_index',
    'audience_fit',
    'created_at',
    'updated_at',
  ],
  hashtag_velocity: [
    'id',
    'post_id',
    'hashtag',
    'snapshot_at',
    'usage_count',
    'views_count',
    'rank_position',
    'velocity_score',
    'created_at',
  ],
  algo_timing: [
    'id',
    'post_id',
    'published_at_local',
    'timezone',
    'day_of_week',
    'local_hour',
    'timing_bucket',
    'early_velocity_score',
    'saturation_score',
    'recommendation',
    'created_at',
    'updated_at',
  ],
};

type TableRoundTripResult = {
  exists: boolean;
  expectedColumns: string[];
  actualColumns: string[];
  columnsMatch: boolean;
  insertedId: number | null;
  queriedBack: boolean;
  deleted: boolean;
  error: string | null;
};

type InsertedRecord = {
  table: string;
  id: number;
};

function normalizeNamedSpecifiers(block: string): string[] {
  return block
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.replace(/^type\s+/, ''))
    .map((part) => {
      const aliasMatch = part.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
      return aliasMatch ? aliasMatch[2] : part;
    });
}

function collectExports(source: string): { names: Set<string>; hasDefaultExport: boolean } {
  const names = new Set<string>();
  let hasDefaultExport = false;

  for (const match of source.matchAll(
    /export\s+(?:type|interface|const|let|var|function|async function|class|enum)\s+([A-Za-z_$][\w$]*)/g
  )) {
    names.add(match[1]);
  }

  for (const match of source.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const specifier of normalizeNamedSpecifiers(match[1])) {
      names.add(specifier);
    }
  }

  if (/export\s+default\s+/m.test(source)) {
    hasDefaultExport = true;
  }

  return { names, hasDefaultExport };
}

function collectSharedTypeImports(source: string): string[] {
  const imported = new Set<string>();

  for (const match of source.matchAll(/import\s+type\s*\{([^}]*)\}\s+from\s+['"]@synthetica\/shared['"]/g)) {
    for (const specifier of normalizeNamedSpecifiers(match[1])) {
      imported.add(specifier);
    }
  }

  return [...imported].sort((left, right) => left.localeCompare(right));
}

function parseImports(source: string): Array<{
  moduleSpecifier: string;
  defaultImport: string | null;
  namedImports: string[];
}> {
  const imports: Array<{
    moduleSpecifier: string;
    defaultImport: string | null;
    namedImports: string[];
  }> = [];

  for (const match of source.matchAll(/import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?/g)) {
    const specifierBlock = match[1].trim();
    const moduleSpecifier = match[2];

    if (specifierBlock.startsWith('* as ')) {
      imports.push({ moduleSpecifier, defaultImport: null, namedImports: [] });
      continue;
    }

    let defaultImport: string | null = null;
    let namedImports: string[] = [];

    if (specifierBlock.startsWith('{')) {
      namedImports = normalizeNamedSpecifiers(specifierBlock.slice(1, -1));
    } else if (specifierBlock.includes('{')) {
      const [defaultPart, namedPart] = specifierBlock.split('{', 2);
      defaultImport = defaultPart.replace(/,$/, '').trim() || null;
      namedImports = normalizeNamedSpecifiers(namedPart.replace(/}$/, ''));
    } else {
      defaultImport = specifierBlock.replace(/^type\s+/, '').trim();
    }

    imports.push({ moduleSpecifier, defaultImport, namedImports });
  }

  return imports;
}

function resolveLocalImport(importerFile: string, moduleSpecifier: string): string | null {
  const candidateBase = moduleSpecifier.startsWith('@/')
    ? path.join(ROOT_DIR, 'packages/dashboard/src', moduleSpecifier.slice(2))
    : path.resolve(path.dirname(importerFile), moduleSpecifier);

  const candidates = [
    candidateBase,
    `${candidateBase}.ts`,
    `${candidateBase}.tsx`,
    `${candidateBase}.js`,
    `${candidateBase}.jsx`,
    path.join(candidateBase, 'index.ts'),
    path.join(candidateBase, 'index.tsx'),
    path.join(candidateBase, 'index.js'),
    path.join(candidateBase, 'index.jsx'),
  ];

  return candidates.find((candidate) => {
    try {
      return require('node:fs').existsSync(candidate);
    } catch {
      return false;
    }
  }) ?? null;
}

function trimOutput(output: string): string | null {
  const trimmed = output.trim();
  if (!trimmed) {
    return null;
  }

  return trimmed.split('\n').slice(0, 40).join('\n');
}

async function verifyDashboardImports() {
  const files = [DASHBOARD_PAGE_FILE, DASHBOARD_PAGE_DETAIL_FILE];
  const checks: Array<{
    file: string;
    moduleSpecifier: string;
    resolvedFile: string | null;
    defaultImport: string | null;
    namedImports: string[];
    missingExports: string[];
    ok: boolean;
  }> = [];

  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const imports = parseImports(source).filter(
      (entry) => entry.moduleSpecifier.startsWith('./') ||
        entry.moduleSpecifier.startsWith('../') ||
        entry.moduleSpecifier.startsWith('@/')
    );

    for (const entry of imports) {
      const resolvedFile = resolveLocalImport(file, entry.moduleSpecifier);
      const missingExports: string[] = [];

      if (!resolvedFile) {
        missingExports.push('__missing_module__');
      } else {
        const targetSource = await readFile(resolvedFile, 'utf8');
        const exports = collectExports(targetSource);

        if (entry.defaultImport && !exports.hasDefaultExport) {
          missingExports.push(`default:${entry.defaultImport}`);
        }

        for (const namedImport of entry.namedImports) {
          if (!exports.names.has(namedImport)) {
            missingExports.push(namedImport);
          }
        }
      }

      checks.push({
        file: path.relative(ROOT_DIR, file),
        moduleSpecifier: entry.moduleSpecifier,
        resolvedFile: resolvedFile ? path.relative(ROOT_DIR, resolvedFile) : null,
        defaultImport: entry.defaultImport,
        namedImports: entry.namedImports,
        missingExports,
        ok: missingExports.length === 0,
      });
    }
  }

  return checks;
}

async function verifySharedTypeExports() {
  const [routeSource, dashboardApiSource, sharedTypesSource] = await Promise.all([
    readFile(ROUTE_FILE, 'utf8'),
    readFile(DASHBOARD_API_FILE, 'utf8'),
    readFile(SHARED_TYPES_FILE, 'utf8'),
  ]);

  const requiredTypes = [
    ...collectSharedTypeImports(routeSource),
    ...collectSharedTypeImports(dashboardApiSource),
  ].sort((left, right) => left.localeCompare(right));
  const uniqueRequiredTypes = [...new Set(requiredTypes)];
  const exports = collectExports(sharedTypesSource);
  const missing = uniqueRequiredTypes.filter((name) => !exports.names.has(name));

  return {
    requiredTypes: uniqueRequiredTypes,
    missing,
    ok: missing.length === 0,
  };
}

async function verifyRoutes() {
  const routeSource = await readFile(ROUTE_FILE, 'utf8');
  const routes = [...routeSource.matchAll(/app\.(get|post|put|delete|patch)\(\s*'([^']+)'/g)].map(
    (match) => ({
      method: match[1],
      path: match[2],
    })
  );
  const getAndPostRoutes = routes.filter((route) => route.method === 'get' || route.method === 'post');

  const missingAnalyticsEndpoints = EXPECTED_ANALYTICS_ENDPOINTS.filter(
    (endpoint) =>
      !routes.some((route) => route.method === endpoint.method && route.path === endpoint.path)
  );

  return {
    registeredCount: getAndPostRoutes.length,
    expectedCount: EXPECTED_ROUTE_COUNT,
    allRoutesRegistered: getAndPostRoutes.length === EXPECTED_ROUTE_COUNT,
    analyticsEndpointsFound: EXPECTED_ANALYTICS_ENDPOINTS.length - missingAnalyticsEndpoints.length,
    analyticsEndpointsExpected: EXPECTED_ANALYTICS_ENDPOINTS.length,
    missingAnalyticsEndpoints,
    totalDeclaredRoutes: routes.length,
    routes,
  };
}

async function verifyAuthMiddleware() {
  const authSource = await readFile(AUTH_FILE, 'utf8');

  return {
    bearerAuthorizationRequired: authSource.includes("startsWith('Bearer ')"),
    supportsSupabaseEs256ViaJwks:
      authSource.includes("header.alg === 'ES256'") &&
      authSource.includes('/auth/v1/.well-known/jwks.json'),
    supportsSupabaseHs256ViaSecret:
      authSource.includes("algorithms: ['HS256']") &&
      authSource.includes('SUPABASE_JWT_SECRET'),
    file: path.relative(ROOT_DIR, AUTH_FILE),
  };
}

async function verifyDatabase() {
  const client = new Client({
    connectionString: CONNECTION_STRING,
    ssl: { rejectUnauthorized: false },
  });

  const runId = `viral-analytics-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const insertedRecords: InsertedRecord[] = [];
  let monitoredPageId: string | null = null;
  let seedPostId: number | null = null;
  let seedPostDeleted = false;
  let monitoredPageDeleted = false;
  const tables: Record<string, TableRoundTripResult> = {};

  for (const [table, expectedColumns] of Object.entries(EXPECTED_TABLE_COLUMNS)) {
    tables[table] = {
      exists: false,
      expectedColumns,
      actualColumns: [],
      columnsMatch: false,
      insertedId: null,
      queriedBack: false,
      deleted: false,
      error: null,
    };
  }

  try {
    await client.connect();

    for (const [table, expectedColumns] of Object.entries(EXPECTED_TABLE_COLUMNS)) {
      const columnsResult = await client.query<{ column_name: string }>(
        `
          SELECT column_name
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1
          ORDER BY ordinal_position
        `,
        [table]
      );
      const actualColumns = columnsResult.rows.map((row) => row.column_name);
      tables[table].exists = actualColumns.length > 0;
      tables[table].actualColumns = actualColumns;
      tables[table].columnsMatch =
        actualColumns.length === expectedColumns.length &&
        actualColumns.every((column, index) => column === expectedColumns[index]);
    }

    monitoredPageId = `page_${runId}`;
    await client.query(
      `
        INSERT INTO monitored_fb_pages (
          id,
          org_id,
          page_url,
          page_name,
          page_category,
          follower_count,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [
        monitoredPageId,
        `test-org-${runId}`,
        `https://example.com/pages/${runId}`,
        `Test Page ${runId}`,
        'Testing',
        1000,
        'active',
      ]
    );

    const seedPostResult = await client.query<{ id: string }>(
      `
        INSERT INTO fb_organic_posts (
          org_id,
          page_id,
          fb_post_id,
          post_url,
          post_type,
          caption,
          likes_count,
          comments_count,
          shares_count,
          viral_score,
          raw_engagement,
          posted_at,
          scraped_at,
          perceptual_hash
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW(), $12)
        RETURNING id
      `,
      [
        `test-org-${runId}`,
        monitoredPageId,
        `fb-post-${runId}`,
        `https://example.com/posts/${runId}`,
        'video',
        `Integration test seed ${runId}`,
        123,
        45,
        6,
        88.5,
        174,
        `hash-${runId}`,
      ]
    );
    seedPostId = Number(seedPostResult.rows[0].id);

    const now = new Date().toISOString();

    const roundTripDefinitions = [
      {
        table: 'viral_dna',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO viral_dna (
                post_id, primary_emotion, hook_style, payoff_style, story_arc,
                cta_style, novelty_score, retention_score, metadata
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              RETURNING id
            `,
            [
              seedPostId,
              'joy',
              'pattern-break',
              'demo',
              'problem-solution',
              'soft',
              0.71,
              0.64,
              { runId },
            ]
          ),
      },
      {
        table: 'velocity_snapshots',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO velocity_snapshots (
                post_id, snapshot_at, minutes_since_publish, views_count, likes_count,
                comments_count, shares_count, saves_count, velocity_score
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              RETURNING id
            `,
            [seedPostId, now, 15, 2500, 320, 44, 12, 8, 0.82]
          ),
      },
      {
        table: 'sound_genome',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO sound_genome (
                post_id, sound_name, sound_creator, sound_url, sound_type,
                bpm, duration_sec, is_original_audio, usage_count, metadata
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
              RETURNING id
            `,
            [
              seedPostId,
              'Test Audio',
              'Synthetica QA',
              `https://example.com/audio/${runId}`,
              'music',
              124,
              30,
              false,
              19,
              { runId },
            ]
          ),
      },
      {
        table: 'engagement_snapshots',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO engagement_snapshots (
                post_id, snapshot_at, reactions_count, comments_count, shares_count,
                saves_count, views_count, engagement_rate
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
              RETURNING id
            `,
            [seedPostId, now, 510, 61, 23, 11, 3100, 0.21]
          ),
      },
      {
        table: 'comment_sentiment',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO comment_sentiment (
                post_id, positive_ratio, neutral_ratio, negative_ratio, sentiment_score,
                sample_size, top_positive_themes, top_negative_themes
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
              RETURNING id
            `,
            [
              seedPostId,
              0.62,
              0.23,
              0.15,
              0.47,
              100,
              JSON.stringify(['hook', 'editing']),
              JSON.stringify(['price']),
            ]
          ),
      },
      {
        table: 'hook_patterns',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO hook_patterns (
                post_id, pattern_type, hook_text, hook_start_ms,
                hook_duration_ms, visual_device, strength_score
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7)
              RETURNING id
            `,
            [seedPostId, 'question', 'Wait for the twist', 0, 2200, 'close-up', 0.9]
          ),
      },
      {
        table: 'geo_arbitrage',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO geo_arbitrage (
                post_id, region_code, region_name, language_code,
                engagement_lift, cpm_efficiency, demand_index, audience_fit
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
              RETURNING id
            `,
            [seedPostId, 'IN-KA', 'Karnataka', 'kn', 1.18, 0.76, 0.84, 0.81]
          ),
      },
      {
        table: 'hashtag_velocity',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO hashtag_velocity (
                post_id, hashtag, snapshot_at, usage_count, views_count,
                rank_position, velocity_score
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7)
              RETURNING id
            `,
            [seedPostId, '#synthetica-test', now, 42, 5000, 3, 0.88]
          ),
      },
      {
        table: 'algo_timing',
        insert: () =>
          client.query<{ id: string }>(
            `
              INSERT INTO algo_timing (
                post_id, published_at_local, timezone, day_of_week, local_hour,
                timing_bucket, early_velocity_score, saturation_score, recommendation
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              RETURNING id
            `,
            [seedPostId, now, 'Asia/Kolkata', 6, 19, 'prime-time', 0.79, 0.31, 'Repeat Saturday']
          ),
      },
    ] as const;

    for (const definition of roundTripDefinitions) {
      try {
        const insertResult = await definition.insert();
        const insertedId = Number(insertResult.rows[0].id);
        insertedRecords.push({ table: definition.table, id: insertedId });
        tables[definition.table].insertedId = insertedId;

        const selectResult = await client.query(
          `SELECT * FROM ${definition.table} WHERE id = $1 LIMIT 1`,
          [insertedId]
        );
        tables[definition.table].queriedBack =
          selectResult.rowCount === 1 &&
          Number(selectResult.rows[0]?.id ?? 0) === insertedId &&
          Number(selectResult.rows[0]?.post_id ?? 0) === seedPostId;
      } catch (error) {
        tables[definition.table].error =
          error instanceof Error ? error.message : String(error);
      }
    }
  } finally {
    for (const record of [...insertedRecords].reverse()) {
      try {
        const deleteResult = await client.query(`DELETE FROM ${record.table} WHERE id = $1`, [record.id]);
        tables[record.table].deleted = deleteResult.rowCount === 1;
      } catch (error) {
        tables[record.table].error =
          tables[record.table].error ??
          (error instanceof Error ? error.message : String(error));
      }
    }

    if (seedPostId !== null) {
      try {
        const deleteSeedPostResult = await client.query('DELETE FROM fb_organic_posts WHERE id = $1', [
          seedPostId,
        ]);
        seedPostDeleted = deleteSeedPostResult.rowCount === 1;
      } catch {
        seedPostDeleted = false;
      }
    }

    if (monitoredPageId !== null) {
      try {
        const deleteMonitoredPageResult = await client.query(
          'DELETE FROM monitored_fb_pages WHERE id = $1',
          [monitoredPageId]
        );
        monitoredPageDeleted = deleteMonitoredPageResult.rowCount === 1;
      } catch {
        monitoredPageDeleted = false;
      }
    }

    await client.end().catch(() => undefined);
  }

  const allTablesPassed = Object.values(tables).every(
    (table) =>
      table.exists &&
      table.columnsMatch &&
      table.insertedId !== null &&
      table.queriedBack &&
      table.deleted &&
      table.error === null
  );

  return {
    connectionOk: true,
    expectedTableCount: Object.keys(EXPECTED_TABLE_COLUMNS).length,
    tables,
    seedPost: {
      inserted: seedPostId !== null,
      id: seedPostId,
      deleted: seedPostDeleted,
    },
    monitoredPage: {
      inserted: monitoredPageId !== null,
      id: monitoredPageId,
      deleted: monitoredPageDeleted,
    },
    computedEndpointsWithoutDedicatedTables: [
      '/posts/:id/contagion',
      '/posts/:id/decay',
    ],
    allTablesPassed,
  };
}

async function verifyDashboardTypecheck() {
  const typecheck = spawnSync(
    'pnpm',
    ['exec', 'tsc', '--noEmit', '-p', 'packages/dashboard/tsconfig.json'],
    {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    }
  );

  return {
    passed: typecheck.status === 0,
    exitCode: typecheck.status,
    stdout: trimOutput(typecheck.stdout),
    stderr: trimOutput(typecheck.stderr),
  };
}

async function main() {
  const summary: Record<string, unknown> = {
    generatedAt: new Date().toISOString(),
    authMiddleware: null,
    database: null,
    routes: null,
    sharedTypes: null,
    dashboard: null,
    overallSuccess: false,
  };

  try {
    const [authMiddleware, routes, sharedTypes, dashboardImportChecks, dashboardTypecheck, database] =
      await Promise.all([
        verifyAuthMiddleware(),
        verifyRoutes(),
        verifySharedTypeExports(),
        verifyDashboardImports(),
        verifyDashboardTypecheck(),
        verifyDatabase(),
      ]);

    const dashboard = {
      staticImportChecks: dashboardImportChecks,
      staticImportsOk: dashboardImportChecks.every((check) => check.ok),
      typecheck: dashboardTypecheck,
    };

    const overallSuccess =
      authMiddleware.bearerAuthorizationRequired &&
      authMiddleware.supportsSupabaseEs256ViaJwks &&
      authMiddleware.supportsSupabaseHs256ViaSecret &&
      routes.allRoutesRegistered &&
      routes.missingAnalyticsEndpoints.length === 0 &&
      sharedTypes.ok &&
      dashboard.staticImportsOk &&
      dashboard.typecheck.passed &&
      database.allTablesPassed &&
      database.seedPost.deleted &&
      database.monitoredPage.deleted;

    summary.authMiddleware = authMiddleware;
    summary.database = database;
    summary.routes = routes;
    summary.sharedTypes = sharedTypes;
    summary.dashboard = dashboard;
    summary.overallSuccess = overallSuccess;

    console.log(JSON.stringify(summary, null, 2));
    if (!overallSuccess) {
      process.exitCode = 1;
    }
  } catch (error) {
    summary.error = error instanceof Error ? error.message : String(error);
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const summary = {
    generatedAt: new Date().toISOString(),
    overallSuccess: false,
    error: error instanceof Error ? error.message : String(error),
  };
  console.log(JSON.stringify(summary, null, 2));
  process.exitCode = 1;
});
