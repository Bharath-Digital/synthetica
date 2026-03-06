import { createMiddleware } from 'hono/factory';
import * as jose from 'jose';
import type { HonoEnv } from '../types.js';
import type { AuthUser, JWTPayload } from '@synthetica/shared';

export const authMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
  const authHeader = c.req.header('Authorization');

  if (!authHeader) {
    return c.json({
      success: false,
      error: 'Missing Authorization header',
    }, 401);
  }

  if (!authHeader.startsWith('Bearer ')) {
    return c.json({
      success: false,
      error: 'Invalid Authorization header format',
    }, 401);
  }

  const token = authHeader.slice(7);

  if (!token) {
    return c.json({
      success: false,
      error: 'Missing token',
    }, 401);
  }

  try {
    const jwtSecret = c.env.SUPABASE_JWT_SECRET;

    if (!jwtSecret) {
      console.error('SUPABASE_JWT_SECRET not configured');
      return c.json({
        success: false,
        error: 'Server configuration error',
      }, 500);
    }

    // Create secret key from the JWT secret
    const secret = new TextEncoder().encode(jwtSecret);

    // Verify the JWT
    const { payload } = await jose.jwtVerify(token, secret, {
      algorithms: ['HS256'],
    });

    const jwtPayload = payload as unknown as JWTPayload;

    // Validate required claims
    if (!jwtPayload.sub || !jwtPayload.email || !jwtPayload.org_id) {
      return c.json({
        success: false,
        error: 'Invalid token claims',
      }, 401);
    }

    // Set user in context
    const user: AuthUser = {
      id: jwtPayload.sub,
      email: jwtPayload.email,
      orgId: jwtPayload.org_id,
      role: (jwtPayload.role as AuthUser['role']) || 'member',
    };

    c.set('user', user);

    await next();
  } catch (error) {
    if (error instanceof jose.errors.JWTExpired) {
      return c.json({
        success: false,
        error: 'Token expired',
      }, 401);
    }

    if (error instanceof jose.errors.JWTClaimValidationFailed) {
      return c.json({
        success: false,
        error: 'Invalid token claims',
      }, 401);
    }

    console.error('JWT verification error:', error);
    return c.json({
      success: false,
      error: 'Invalid token',
    }, 401);
  }
});
