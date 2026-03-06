import type { D1Database, R2Bucket, KVNamespace } from '@cloudflare/workers-types';
import type { AuthUser } from '@synthetica/shared';

export interface Env {
  // D1 Database
  SYNTHETICA_DB: D1Database;

  // R2 Storage
  SYNTHETICA_ASSETS: R2Bucket;

  // KV Namespaces (optional)
  RATE_LIMIT_KV?: KVNamespace;

  // Environment variables
  NEON_URL: string;
  SUPABASE_JWT_SECRET: string;
  ANTHROPIC_API_KEY: string;
  OPENAI_API_KEY?: string;
  API_VERSION: string;
}

export interface Variables {
  user: AuthUser;
  requestId: string;
}

export type HonoEnv = {
  Bindings: Env;
  Variables: Variables;
};
