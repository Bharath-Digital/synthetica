import { createMiddleware } from 'hono/factory';
import type { HonoEnv } from '../types.js';

/**
 * Org context middleware
 * Extracts org_id from JWT claims or X-Org-Id header
 * Validates that the user has access to the specified org
 */
export const orgContextMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
  const user = c.get('user');

  if (!user) {
    return c.json({
      success: false,
      error: 'Authentication required',
    }, 401);
  }

  // Get org_id from header (allows switching orgs for multi-org users)
  const headerOrgId = c.req.header('X-Org-Id');

  // Use header org_id if provided, otherwise use JWT org_id
  const requestedOrgId = headerOrgId || user.orgId;

  if (!requestedOrgId) {
    return c.json({
      success: false,
      error: 'Organization context required',
    }, 400);
  }

  // If user is trying to access a different org than their JWT org,
  // validate membership (in production, query the database)
  if (headerOrgId && headerOrgId !== user.orgId) {
    // For now, only allow access to user's own org
    // TODO: Query org_members table to validate multi-org membership
    const hasAccess = await validateOrgMembership(user.id, headerOrgId, c.env);

    if (!hasAccess) {
      return c.json({
        success: false,
        error: 'Access denied to organization',
      }, 403);
    }
  }

  // Update user context with the active org
  c.set('user', {
    ...user,
    orgId: requestedOrgId,
  });

  await next();
});

/**
 * Validate that a user has membership in the specified organization
 * Returns true if user has access, false otherwise
 */
async function validateOrgMembership(
  userId: string,
  orgId: string,
  _env: HonoEnv['Bindings']
): Promise<boolean> {
  // TODO: Implement actual org membership lookup
  // Example implementation:
  // const result = await env.SYNTHETICA_DB.prepare(
  //   'SELECT 1 FROM org_members WHERE user_id = ? AND org_id = ?'
  // ).bind(userId, orgId).first();
  // return !!result;

  // For now, log the validation attempt and deny cross-org access
  console.log(`Validating org membership: user=${userId}, org=${orgId}`);
  return false;
}

/**
 * Get the current org_id from context
 * Must be called after orgContextMiddleware
 */
export function getOrgId(c: { get: (key: 'user') => { orgId: string } | undefined }): string {
  const user = c.get('user');
  if (!user?.orgId) {
    throw new Error('Org context not available - ensure orgContextMiddleware is applied');
  }
  return user.orgId;
}

/**
 * Higher-order function that ensures org context is available
 */
export function withOrgContext<T extends { get: (key: 'user') => { orgId: string } | undefined }>(
  handler: (c: T, orgId: string) => Promise<Response>
) {
  return async (c: T): Promise<Response> => {
    const orgId = getOrgId(c);
    return handler(c, orgId);
  };
}
