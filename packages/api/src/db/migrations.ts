/**
 * D1 Migration Runner for Cloudflare Workers
 *
 * Reads SQL migrations from the migrations/ directory and applies them
 * in order. Tracks applied migrations in _migrations table.
 *
 * Each migration file should export up() and down() functions for
 * rollback support.
 */

import type { D1Database } from '@cloudflare/workers-types';

export interface Migration {
  name: string;
  up: string;
  down: string;
}

export interface AppliedMigration {
  name: string;
  applied_at: string;
}

/**
 * Initialize the migrations tracking table if it doesn't exist
 */
export async function initMigrationsTable(db: D1Database): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

/**
 * Get list of already applied migrations
 */
export async function getAppliedMigrations(
  db: D1Database
): Promise<AppliedMigration[]> {
  const result = await db
    .prepare('SELECT name, applied_at FROM _migrations ORDER BY id ASC')
    .all<AppliedMigration>();

  return result.results;
}

/**
 * Check if a specific migration has been applied
 */
export async function isMigrationApplied(
  db: D1Database,
  name: string
): Promise<boolean> {
  const result = await db
    .prepare('SELECT 1 FROM _migrations WHERE name = ?')
    .bind(name)
    .first();

  return result !== null;
}

/**
 * Apply a single migration and record it
 */
export async function applyMigration(
  db: D1Database,
  migration: Migration
): Promise<void> {
  // Execute the up migration
  await db.exec(migration.up);

  // Record the migration
  await db
    .prepare('INSERT INTO _migrations (name) VALUES (?)')
    .bind(migration.name)
    .run();
}

/**
 * Rollback a single migration
 */
export async function rollbackMigration(
  db: D1Database,
  migration: Migration
): Promise<void> {
  // Execute the down migration
  await db.exec(migration.down);

  // Remove the migration record
  await db
    .prepare('DELETE FROM _migrations WHERE name = ?')
    .bind(migration.name)
    .run();
}

/**
 * Run all pending migrations in order
 */
export async function runMigrations(
  db: D1Database,
  migrations: Migration[]
): Promise<{ applied: string[]; skipped: string[] }> {
  await initMigrationsTable(db);

  const applied: string[] = [];
  const skipped: string[] = [];

  // Sort migrations by name (assumes naming like 0001_name, 0002_name)
  const sortedMigrations = [...migrations].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  for (const migration of sortedMigrations) {
    const alreadyApplied = await isMigrationApplied(db, migration.name);

    if (alreadyApplied) {
      skipped.push(migration.name);
      continue;
    }

    try {
      await applyMigration(db, migration);
      applied.push(migration.name);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to apply migration ${migration.name}: ${message}`);
    }
  }

  return { applied, skipped };
}

/**
 * Rollback the last N migrations
 */
export async function rollback(
  db: D1Database,
  migrations: Migration[],
  count: number = 1
): Promise<string[]> {
  await initMigrationsTable(db);

  const appliedMigrations = await getAppliedMigrations(db);
  const rolledBack: string[] = [];

  // Get the last N applied migrations in reverse order
  const toRollback = appliedMigrations.slice(-count).reverse();

  for (const applied of toRollback) {
    const migration = migrations.find((m) => m.name === applied.name);

    if (!migration) {
      throw new Error(
        `Migration ${applied.name} was applied but definition not found`
      );
    }

    try {
      await rollbackMigration(db, migration);
      rolledBack.push(migration.name);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Failed to rollback migration ${migration.name}: ${message}`
      );
    }
  }

  return rolledBack;
}

/**
 * Get migration status
 */
export async function getMigrationStatus(
  db: D1Database,
  migrations: Migration[]
): Promise<{
  pending: string[];
  applied: AppliedMigration[];
}> {
  await initMigrationsTable(db);

  const applied = await getAppliedMigrations(db);
  const appliedNames = new Set(applied.map((m) => m.name));

  const pending = migrations
    .filter((m) => !appliedNames.has(m.name))
    .map((m) => m.name)
    .sort();

  return { pending, applied };
}

// ============================================
// Migration Definitions
// Import and register migrations here
// ============================================

/**
 * Parse a SQL migration file that contains -- UP and -- DOWN markers
 */
export function parseMigrationSQL(name: string, sql: string): Migration {
  const upMatch = sql.match(/-- UP\s*([\s\S]*?)(?=-- DOWN|$)/i);
  const downMatch = sql.match(/-- DOWN\s*([\s\S]*?)$/i);

  if (!upMatch) {
    // If no markers, assume entire file is UP, no DOWN
    return {
      name,
      up: sql.trim(),
      down: `-- No rollback defined for ${name}`,
    };
  }

  return {
    name,
    up: upMatch[1]?.trim() ?? '',
    down: downMatch?.[1]?.trim() ?? `-- No rollback defined for ${name}`,
  };
}
