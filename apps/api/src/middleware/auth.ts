import type { Context, Next } from 'hono';
import { CommerceApiError, ERROR_CODES, type Role } from '@ecommerce/shared';
import { verifyJwt } from '../crypto/crypto.js';
import type { AppVariables, Env } from '../env.js';

export async function optionalAuthMiddleware(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next
): Promise<Response | void> {
  const authHeader = c.req.header('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const claims = await verifyJwt(token, c.env.JWT_SECRET);
    if (!claims) {
      throw new CommerceApiError(
        ERROR_CODES.UNAUTHORIZED,
        'Invalid or expired authentication token.',
        401,
        undefined,
        c.get('correlationId')
      );
    }

    const tenant = c.get('tenant');
    if (claims.tid !== tenant.tenantId && claims.role !== 'platform_operator') {
      throw new CommerceApiError(
        ERROR_CODES.FORBIDDEN,
        'Token tenant scope does not match resolved storefront tenant.',
        403,
        undefined,
        c.get('correlationId')
      );
    }

    c.set('auth', {
      actorId: claims.sub,
      tenantId: claims.tid,
      role: claims.role as Role,
      email: claims.email,
    });
  }

  await next();
}

export function requireRoles(...allowedRoles: Role[]) {
  return async (
    c: Context<{ Bindings: Env; Variables: AppVariables }>,
    next: Next
  ): Promise<Response | void> => {
    const auth = c.get('auth');
    if (!auth) {
      throw new CommerceApiError(
        ERROR_CODES.UNAUTHORIZED,
        'Authentication required for this operation.',
        401,
        undefined,
        c.get('correlationId')
      );
    }

    if (!allowedRoles.includes(auth.role)) {
      throw new CommerceApiError(
        ERROR_CODES.FORBIDDEN,
        'Insufficient role permissions.',
        403,
        { requiredRoles: allowedRoles },
        c.get('correlationId')
      );
    }

    await next();
  };
}
