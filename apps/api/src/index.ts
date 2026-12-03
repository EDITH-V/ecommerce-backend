import { Hono } from 'hono';
import { ZodError } from 'zod';
import { CommerceApiError, ERROR_CODES } from '@ecommerce/shared';
import { optionalAuthMiddleware } from './middleware/auth.js';
import { correlationMiddleware, resolveTenantMiddleware } from './middleware/tenant.js';
import { adminRoutes } from './modules/admin.js';
import { cartRoutes } from './modules/cart.js';
import { catalogRoutes } from './modules/catalog.js';
import { checkoutRoutes, webhookRoutes } from './modules/checkout.js';
import { inventoryRoutes } from './modules/inventory.js';
import { pricingRoutes } from './modules/pricing.js';
import { storefrontRoutes } from './modules/storefront.js';
import { OPENAPI_SPEC } from './openapi.js';
import { runScheduledMaintenance } from './scheduled.js';
import type { AppVariables, Env } from './env.js';

export { InventoryCoordinatorDO } from './durable-objects/InventoryCoordinatorDO.js';

export function createApp() {
  const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

  app.use('*', correlationMiddleware);

  // Health & OpenAPI (public)
  app.get('/health', (c) =>
    c.json({ status: 'ok', runtime: 'cloudflare-workers', correlationId: c.get('correlationId') })
  );
  app.get('/v1/openapi.json', (c) => c.json(OPENAPI_SPEC));

  // CORS preflight
  app.options('/v1/*', (c) => {
    c.header('Access-Control-Allow-Origin', '*');
    c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    c.header(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Storefront-Key, Idempotency-Key, If-Match, X-Correlation-Id'
    );
    return c.body(null, 204);
  });

  // Payment provider webhooks (authenticated via HMAC signature, not storefront key)
  app.route('/v1', webhookRoutes);

  // All tenant-scoped /v1 routes
  const v1 = new Hono<{ Bindings: Env; Variables: AppVariables }>();
  v1.use('*', resolveTenantMiddleware);
  v1.use('*', optionalAuthMiddleware);

  v1.route('/', storefrontRoutes);
  v1.route('/', catalogRoutes);
  v1.route('/', pricingRoutes);
  v1.route('/', cartRoutes);
  v1.route('/', inventoryRoutes);
  v1.route('/', checkoutRoutes);
  v1.route('/', adminRoutes);

  app.route('/v1', v1);

  app.onError((err, c) => {
    const correlationId = c.get('correlationId');
    if (err instanceof CommerceApiError) {
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            correlationId,
            ...(err.details ? { details: err.details } : {}),
          },
        },
        err.status as 400
      );
    }

    if (err instanceof ZodError) {
      return c.json(
        {
          error: {
            code: ERROR_CODES.VALIDATION_FAILED,
            message: 'Request validation failed.',
            correlationId,
            details: { issues: err.issues },
          },
        },
        400
      );
    }

    console.error('Unhandled API Error:', err);
    return c.json(
      {
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: 'An unexpected error occurred.',
          correlationId,
        },
      },
      500
    );
  });

  return app;
}

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledMaintenance(env));
  },
};
