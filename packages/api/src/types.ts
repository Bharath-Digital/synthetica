import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import type { AuthUser } from '@synthetica/shared';

export interface Env {
  // D1 Database
  SYNTHETICA_DB: D1Database;

  // R2 Storage
  SYNTHETICA_ASSETS: R2Bucket;

  // Environment variables
  NEON_URL: string;
  SUPABASE_JWT_SECRET: string;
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
