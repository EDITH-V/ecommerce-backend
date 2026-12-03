import { Hono } from 'hono';
import { z } from 'zod';
import {
  CommerceApiError,
  ERROR_CODES,
  TenantConfigSchema,
  type OrderState,
} from '@ecommerce/shared';
import { generateWebhookSignature } from '../adapters/payment.js';
import { signJwt } from '../crypto/crypto.js';
import { requireRoles } from '../middleware/auth.js';
import { releaseReservationsForCheckout } from './inventory.js';
import type { AppVariables, Env } from '../env.js';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const ALLOWED_TRANSITIONS: Record<OrderState, OrderState[]> = {
  pending_payment: ['confirmed', 'payment_failed', 'cancelled'],
  confirmed: ['accepted', 'cancelled', 'refund_pending'],
  accepted: ['fulfilling', 'cancelled', 'refund_pending'],
  fulfilling: ['shipped', 'ready_for_pickup', 'needs_review'],
  shipped: ['completed', 'refund_pending'],
  ready_for_pickup: ['completed', 'refund_pending'],
  completed: ['refund_pending'],
  payment_failed: ['cancelled'],
  cancelled: [],
  refund_pending: ['refunded', 'needs_review'],
  refunded: [],
  needs_review: ['accepted', 'cancelled', 'refund_pending'],
};

adminRoutes.get(
  '/admin/orders',
  requireRoles('tenant_admin', 'support', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const state = c.req.query('state');
    const sql = state
      ? `SELECT id, order_number, state, fulfillment_mode, currency, grand_total_minor, created_at
         FROM orders WHERE tenant_id = ? AND state = ? ORDER BY created_at DESC LIMIT 50`
      : `SELECT id, order_number, state, fulfillment_mode, currency, grand_total_minor, created_at
         FROM orders WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50`;

    const res = state
      ? await c.env.DB.prepare(sql).bind(tenant.tenantId, state).all()
      : await c.env.DB.prepare(sql).bind(tenant.tenantId).all();

    return c.json({ items: res.results });
  }
);

const TransitionOrderSchema = z.object({
  targetState: z.enum([
    'pending_payment',
    'confirmed',
    'accepted',
    'fulfilling',
    'shipped',
    'ready_for_pickup',
    'completed',
    'payment_failed',
    'cancelled',
    'refund_pending',
    'refunded',
    'needs_review',
  ]),
  reason: z.string().min(2).max(200),
});

adminRoutes.patch(
  '/admin/orders/:orderId/state',
  requireRoles('tenant_admin', 'support', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const auth = c.get('auth')!;
    const orderId = c.req.param('orderId');
    const body = TransitionOrderSchema.parse(await c.req.json());

    const order = await c.env.DB.prepare(
      `SELECT id, checkout_id, state FROM orders WHERE tenant_id = ? AND id = ? LIMIT 1`
    )
      .bind(tenant.tenantId, orderId)
      .first<{ id: string; checkout_id: string; state: OrderState }>();

    if (!order) {
      throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Order not found.', 404);
    }

    const allowed = ALLOWED_TRANSITIONS[order.state] ?? [];
    if (!allowed.includes(body.targetState)) {
      throw new CommerceApiError(
        ERROR_CODES.CONFLICT,
        `Invalid state transition from "${order.state}" to "${body.targetState}".`,
        409,
        { allowedTransitions: allowed }
      );
    }

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE orders SET state = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?`
      ).bind(body.targetState, order.id, tenant.tenantId),
      c.env.DB.prepare(
        `INSERT INTO audit_events (id, tenant_id, actor, action, target_type, target_id, summary_json, correlation_id)
         VALUES (?, ?, ?, 'order.state_changed', 'order', ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        auth.actorId,
        order.id,
        JSON.stringify({ from: order.state, to: body.targetState, reason: body.reason }),
        c.get('correlationId')
      ),
    ]);

    if (body.targetState === 'cancelled') {
      await releaseReservationsForCheckout(c.env.DB, tenant.tenantId, order.checkout_id, 'released');
    }

    return c.json({ orderId: order.id, previousState: order.state, state: body.targetState });
  }
);

adminRoutes.get(
  '/admin/tenants/config',
  requireRoles('tenant_admin', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    return c.json({
      tenantId: tenant.tenantId,
      revision: tenant.configRevision,
      config: tenant.config,
    });
  }
);

adminRoutes.put(
  '/admin/tenants/config',
  requireRoles('tenant_admin', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const auth = c.get('auth')!;
    const newConfig = TenantConfigSchema.parse(await c.req.json());
    const nextRevision = tenant.configRevision + 1;

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE tenant_config_revisions SET is_active = 0 WHERE tenant_id = ? AND is_active = 1`
      ).bind(tenant.tenantId),
      c.env.DB.prepare(
        `INSERT INTO tenant_config_revisions
         (id, tenant_id, revision, schema_version, config_json, is_active, activated_at, actor)
         VALUES (?, ?, ?, ?, ?, 1, datetime('now'), ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        nextRevision,
        newConfig.schemaVersion,
        JSON.stringify(newConfig),
        auth.actorId
      ),
      c.env.DB.prepare(
        `INSERT INTO audit_events (id, tenant_id, actor, action, target_type, target_id, summary_json, correlation_id)
         VALUES (?, ?, ?, 'tenant.config_activated', 'tenant', ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        auth.actorId,
        tenant.tenantId,
        JSON.stringify({ revision: nextRevision }),
        c.get('correlationId')
      ),
    ]);

    return c.json({ tenantId: tenant.tenantId, revision: nextRevision, config: newConfig });
  }
);

adminRoutes.get(
  '/admin/audit-events',
  requireRoles('tenant_admin', 'support', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const res = await c.env.DB.prepare(
      `SELECT id, actor, action, target_type, target_id, summary_json, correlation_id, created_at
       FROM audit_events
       WHERE tenant_id = ?
       ORDER BY created_at DESC
       LIMIT 100`
    )
      .bind(tenant.tenantId)
      .all();

    return c.json({ items: res.results });
  }
);

/**
 * Sandbox helper: allows storefronts in development/sandbox mode to simulate a
 * signed payment gateway webhook callback without embedding WEBHOOK_SECRET in browser code.
 */
adminRoutes.post('/sandbox/simulate-payment', async (c) => {
  if (c.env.ENVIRONMENT === 'production') {
    throw new CommerceApiError(ERROR_CODES.FORBIDDEN, 'Disabled in production.', 403);
  }
  const body = z
    .object({
      provider: z.string().default('sandbox-razorpay'),
      providerReference: z.string().min(1),
      outcome: z.enum(['payment.captured', 'payment.failed']).default('payment.captured'),
    })
    .parse(await c.req.json());

  const webhookPayload = JSON.stringify({
    eventId: `evt_${crypto.randomUUID().slice(0, 12)}`,
    eventType: body.outcome,
    providerReference: body.providerReference,
  });

  const sig = await generateWebhookSignature(webhookPayload, c.env.WEBHOOK_SECRET);

  // Dispatch internally to the webhook endpoint
  const url = new URL(c.req.url);
  const webhookReq = new Request(`${url.origin}/v1/webhooks/${body.provider}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Webhook-Signature': sig,
    },
    body: webhookPayload,
  });

  // Return signed payload so caller or internal router can process
  return c.json({ webhookUrl: webhookReq.url, signature: sig, payload: JSON.parse(webhookPayload) });
});

/**
 * Dev/sandbox token issuer for testing tenant-scoped RBAC.
 */
adminRoutes.post('/auth/sandbox-token', async (c) => {
  if (c.env.ENVIRONMENT === 'production') {
    throw new CommerceApiError(ERROR_CODES.FORBIDDEN, 'Disabled in production.', 403);
  }
  const tenant = c.get('tenant');
  const body = z
    .object({
      actorId: z.string().default('usr_admin_01'),
      role: z
        .enum([
          'shopper',
          'tenant_admin',
          'catalog_operator',
          'inventory_operator',
          'support',
          'platform_operator',
        ])
        .default('tenant_admin'),
      email: z.string().email().default('admin@store.local'),
    })
    .parse(await c.req.json());

  const token = await signJwt(
    { sub: body.actorId, tid: tenant.tenantId, role: body.role, email: body.email },
    c.env.JWT_SECRET,
    3600
  );

  return c.json({ token, tenantId: tenant.tenantId, role: body.role, expiresIn: 3600 });
});
