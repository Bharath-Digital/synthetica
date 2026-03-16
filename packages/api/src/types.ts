import type { D1Database, R2Bucket, KVNamespace, Hyperdrive } from '@cloudflare/workers-types';
import type { AuthUser } from '@synthetica/shared';

export interface Env {
  // D1 Database
  SYNTHETICA_DB: D1Database;

  // R2 Storage
  SYNTHETICA_ASSETS: R2Bucket;

  // Hyperdrive (proxied Postgres)
  HYPERDRIVE?: Hyperdrive;

  // KV Namespaces (optional)
  RATE_LIMIT_KV?: KVNamespace;

  // Environment variables
  NEON_DATABASE_URL?: string;
  NEON_URL: string;
  SUPABASE_JWT_SECRET: string;
  SUPABASE_URL?: string;
  SUPABASE_PROJECT_REF?: string;
  ANTHROPIC_API_KEY: string;
  OPENAI_API_KEY?: string;
  APIFY_TOKEN?: string;
  APIFY_WEBHOOK_SECRET?: string;
  API_VERSION: string;
  SCRAPER_ENDPOINT_URL?: string;

  // CISE scraper API keys
  YOUTUBE_API_KEY?: string;
  META_ACCESS_TOKEN?: string;
  META_AD_LIBRARY_TOKEN?: string;
  GOOGLE_API_KEY?: string;
  LLM_PROVIDER?: string;
}

export interface Variables {
  user: AuthUser;
  requestId: string;
}

export type HonoEnv = {
  Bindings: Env;
  Variables: Variables;
};
