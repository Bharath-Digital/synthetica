// @ts-nocheck
import { createMiddleware } from 'hono/factory';
import type { Context, Next } from 'hono';
import * as jose from 'jose';
import type { HonoEnv, Env } from '../types.js';
import type { AuthUser, JWTPayload } from '@synthetica/shared';

/**
 * Verify Supabase JWT and extract user info
 */
async function verifyToken(
  token: string,
  env: Env
): Promise<{ user: AuthUser } | { error: string; status: number }> {
  const jwtSecret = env.SUPABASE_JWT_SECRET;

  if (!jwtSecret) {
    console.error('SUPABASE_JWT_SECRET not configured');
    return { error: 'Server configuration error', status: 500 };
  }

  try {
    const secret = new TextEncoder().encode(jwtSecret);
    const { payload } = await jose.jwtVerify(token, secret, {
      algorithms: ['HS256'],
    });

    const jwtPayload = payload as unknown as JWTPayload;

    if (!jwtPayload.sub || !jwtPayload.email) {
      return { error: 'Invalid token claims', status: 401 };
    }

    const user: AuthUser = {
      id: jwtPayload.sub,
      email: jwtPayload.email,
      orgId: jwtPayload.org_id || '',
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
