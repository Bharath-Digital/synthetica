// @ts-nocheck
import { createMiddleware } from 'hono/factory';
import type { Context, Next } from 'hono';
import * as jose from 'jose';
import type { HonoEnv, Env } from '../types.js';
import type { AuthUser, JWTPayload } from '@synthetica/shared';

// Cache JWKS to avoid fetching on every request
let cachedJWKS: jose.JSONWebKeySet | null = null;
let jwksCachedAt = 0;
const JWKS_CACHE_TTL = 3600_000; // 1 hour

async function getJWKS(supabaseUrl: string): Promise<jose.JSONWebKeySet> {
  const now = Date.now();
  if (cachedJWKS && now - jwksCachedAt < JWKS_CACHE_TTL) {
    return cachedJWKS;
  }

  const jwksUrl = `${supabaseUrl}/auth/v1/.well-known/jwks.json`;
  const response = await fetch(jwksUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch JWKS: ${response.status}`);
  }

  cachedJWKS = await response.json() as jose.JSONWebKeySet;
  jwksCachedAt = now;
  return cachedJWKS;
}

/**
 * Verify Supabase JWT — supports both ES256 (JWKS) and HS256 (secret) tokens
 */
async function verifyToken(
  token: string,
  env: Env
): Promise<{ user: AuthUser } | { error: string; status: number }> {
  try {
    // Decode header to check algorithm
    const header = jose.decodeProtectedHeader(token);
    let payload: jose.JWTPayload;

    if (header.alg === 'ES256') {
      // Newer Supabase: asymmetric ES256 — verify with JWKS
      const supabaseUrl = env.SUPABASE_URL || `https://${env.SUPABASE_PROJECT_REF || 'tfkmgftzcwvvfbudoafx'}.supabase.co`;
      const jwks = await getJWKS(supabaseUrl);
      const keySet = jose.createLocalJWKSet(jwks);
      const result = await jose.jwtVerify(token, keySet, {
        algorithms: ['ES256'],
      });
      payload = result.payload;
    } else {
      // Legacy Supabase: symmetric HS256 — verify with secret
      const jwtSecret = env.SUPABASE_JWT_SECRET;
      if (!jwtSecret) {
        console.error('SUPABASE_JWT_SECRET not configured for HS256 token');
        return { error: 'Server configuration error', status: 500 };
      }
      const secret = new TextEncoder().encode(jwtSecret);
      const result = await jose.jwtVerify(token, secret, {
        algorithms: ['HS256'],
      });
      payload = result.payload;
    }

    const jwtPayload = payload as unknown as JWTPayload;

    if (!jwtPayload.sub || !jwtPayload.email) {
      return { error: 'Invalid token claims', status: 401 };
    }

    const user: AuthUser = {
      id: jwtPayload.sub,
      email: jwtPayload.email,
      orgId: jwtPayload.org_id || jwtPayload.sub, // Default org to user ID if no org claim
      role: (jwtPayload.role as AuthUser['role']) || 'member',
    };

    return { user };
  } catch (error) {
    if (error instanceof jose.errors.JWTExpired) {
      return { error: 'Token expired', status: 401 };
    }
    if (error instanceof jose.errors.JWTClaimValidationFailed) {
      return { error: 'Invalid token claims', status: 401 };
    }
    console.error('JWT verification error:', error);
    return { error: 'Invalid token', status: 401 };
  }
}

/**
 * Extract Bearer token from Authorization header
 */
function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7);
  return token || null;
}

/**
 * Auth middleware that requires valid authentication
 */
export const authMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
  const authHeader = c.req.header('Authorization');
  const token = extractBearerToken(authHeader);

  if (!token) {
    return c.json({
      success: false,
      error: 'Missing or invalid Authorization header',
    }, 401);
  }

  const result = await verifyToken(token, c.env);

  if ('error' in result) {
    return c.json({ success: false, error: result.error }, result.status);
  }

  c.set('user', result.user);
  await next();
});

/**
 * Optional auth middleware that allows unauthenticated requests
 * Sets user in context if valid token is provided, otherwise continues without user
 */
export const optionalAuthMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
  const authHeader = c.req.header('Authorization');
  const token = extractBearerToken(authHeader);

  if (token) {
    const result = await verifyToken(token, c.env);
    if ('user' in result) {
      c.set('user', result.user);
    }
  }

  await next();
});

/**
 * Higher-order function wrapper for protected route handlers
 * Use: app.get('/route', withAuth(async (c) => { ... }))
 */
export function withAuth<E extends HonoEnv>(
  handler: (c: Context<E>, next: Next) => Promise<Response | void>
) {
  return async (c: Context<E>, next: Next) => {
    const authHeader = c.req.header('Authorization');
    const token = extractBearerToken(authHeader);

    if (!token) {
      return c.json({
        success: false,
        error: 'Missing or invalid Authorization header',
      }, 401);
    }

    const result = await verifyToken(token, c.env as unknown as Env);

    if ('error' in result) {
      return c.json({ success: false, error: result.error }, result.status);
    }

    c.set('user', result.user);
    return handler(c, next);
  };
}

/**
 * Higher-order function wrapper for public routes with optional auth
 * Use: app.get('/public', optionalAuth(async (c) => { ... }))
 */
export function optionalAuth<E extends HonoEnv>(
  handler: (c: Context<E>, next: Next) => Promise<Response | void>
) {
  return async (c: Context<E>, next: Next) => {
    const authHeader = c.req.header('Authorization');
    const token = extractBearerToken(authHeader);

    if (token) {
      const result = await verifyToken(token, c.env as unknown as Env);
      if ('user' in result) {
        c.set('user', result.user);
      }
    }

    return handler(c, next);
  };
}
