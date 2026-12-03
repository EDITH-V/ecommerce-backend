import { Hono } from 'hono';
import { z } from 'zod';
import { CommerceApiError, ERROR_CODES, type QuoteLineInput } from '@ecommerce/shared';
import { requireRoles } from '../middleware/auth.js';
import type { AppVariables, Env } from '../env.js';

export const inventoryRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

/**
 * Reserves stock atomically using:
 * 1) Cloudflare Durable Object (InventoryCoordinatorDO) serialized lock per tenant + variant set
 * 2) D1 conditional UPDATE ensuring (on_hand - reserved - safety_stock) >= qty
 * 3) Durable inventory_reservations rows with expiry
 */
export async function reserveStockAtomically(
  env: Env,
  tenantId: string,
  checkoutId: string,
  items: QuoteLineInput[],
  ttlSeconds: number
): Promise<string> {
  const sortedItems = [...items].sort((a, b) => a.variantId.localeCompare(b.variantId));
  const variantIds = sortedItems.map((i) => i.variantId);
  const lockOwner = checkoutId;

  // Step 1: Acquire serialized lock from Durable Object (if binding exists)
  const doId = env.INVENTORY_DO.idFromName(tenantId);
  const stub = env.INVENTORY_DO.get(doId);
  const lockRes = await stub.fetch('https://inventory-do/acquire', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variantIds, lockOwner, ttlMs: 10_000 }),
  });

  if (!lockRes.ok) {
    throw new CommerceApiError(
      ERROR_CODES.INSUFFICIENT_STOCK,
      'Concurrent checkout in progress for this item. Please retry.',
      409
    );
  }

  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

  try {
    const location = await env.DB.prepare(
      `SELECT id FROM inventory_locations WHERE tenant_id = ? AND is_default = 1 LIMIT 1`
    )
      .bind(tenantId)
      .first<{ id: string }>();

    if (!location) {
      throw new CommerceApiError(
        ERROR_CODES.INTERNAL_ERROR,
        'Default inventory location missing for tenant.',
        500
      );
    }

    const reservedSoFar: Array<{ variantId: string; quantity: number }> = [];

    // Step 2: Conditional atomic UPDATE per variant in deterministic sorted order
    for (const item of sortedItems) {
      const updateResult = await env.DB.prepare(
        `UPDATE inventory_balances
         SET reserved = reserved + ?,
             version = version + 1,
             updated_at = datetime('now')
         WHERE tenant_id = ?
           AND location_id = ?
           AND variant_id = ?
           AND (on_hand - reserved - safety_stock) >= ?`
      )
        .bind(item.quantity, tenantId, location.id, item.variantId, item.quantity)
        .run();

      if (!updateResult.meta.changes || updateResult.meta.changes === 0) {
        // Rollback any partial reservations in this checkout
        for (const prev of reservedSoFar) {
          await env.DB.prepare(
            `UPDATE inventory_balances
             SET reserved = MAX(0, reserved - ?),
                 version = version + 1,
                 updated_at = datetime('now')
             WHERE tenant_id = ? AND location_id = ? AND variant_id = ?`
          )
            .bind(prev.quantity, tenantId, location.id, prev.variantId)
            .run();
        }

        throw new CommerceApiError(
          ERROR_CODES.INSUFFICIENT_STOCK,
          `Insufficient stock to reserve variant ${item.variantId}.`,
          409,
          { variantId: item.variantId }
        );
      }

      reservedSoFar.push(item);
    }

    // Step 3: Record durable reservation rows
    const reservationStmts = sortedItems.map((item) =>
      env.DB.prepare(
        `INSERT INTO inventory_reservations
         (id, tenant_id, checkout_id, location_id, variant_id, quantity, state, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`
      ).bind(
        `res_${crypto.randomUUID().slice(0, 14)}`,
        tenantId,
        checkoutId,
        location.id,
        item.variantId,
        item.quantity,
        expiresAt
      )
    );

    await env.DB.batch(reservationStmts);
    return expiresAt;
  } finally {
    await stub.fetch('https://inventory-do/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variantIds }),
    });
  }
}

/**
 * Commits active reservations when payment is confirmed:
 * converts reserved stock into an immutable on_hand decrement + inventory_movements.
 */
export async function commitReservationsForCheckout(
  db: D1Database,
  tenantId: string,
  checkoutId: string,
  orderId: string
): Promise<void> {
  const resRows = await db
    .prepare(
      `SELECT id, location_id, variant_id, quantity
       FROM inventory_reservations
       WHERE tenant_id = ? AND checkout_id = ? AND state = 'active'`
    )
    .bind(tenantId, checkoutId)
    .all<{ id: string; location_id: string; variant_id: string; quantity: number }>();

  if (resRows.results.length === 0) return;

  const stmts: D1PreparedStatement[] = [];
  for (const r of resRows.results) {
    stmts.push(
      db
        .prepare(
          `UPDATE inventory_reservations
           SET state = 'committed', updated_at = datetime('now')
           WHERE id = ? AND state = 'active'`
        )
        .bind(r.id),
      db
        .prepare(
          `UPDATE inventory_balances
           SET on_hand = MAX(0, on_hand - ?),
               reserved = MAX(0, reserved - ?),
               version = version + 1,
               updated_at = datetime('now')
           WHERE tenant_id = ? AND location_id = ? AND variant_id = ?`
        )
        .bind(r.quantity, r.quantity, tenantId, r.location_id, r.variant_id),
      db
        .prepare(
          `INSERT INTO inventory_movements
           (id, tenant_id, location_id, variant_id, delta, reason, reference_id, actor)
           VALUES (?, ?, ?, ?, ?, 'order_confirmed', ?, 'system:payment_webhook')`
        )
        .bind(crypto.randomUUID(), tenantId, r.location_id, r.variant_id, -r.quantity, orderId)
    );
  }

  await db.batch(stmts);
}

/**
 * Releases active reservations on payment failure, cancellation, or expiry.
 */
export async function releaseReservationsForCheckout(
  db: D1Database,
  tenantId: string,
  checkoutId: string,
  targetState: 'released' | 'expired' = 'released'
): Promise<void> {
  const resRows = await db
    .prepare(
      `SELECT id, location_id, variant_id, quantity
       FROM inventory_reservations
       WHERE tenant_id = ? AND checkout_id = ? AND state = 'active'`
    )
    .bind(tenantId, checkoutId)
    .all<{ id: string; location_id: string; variant_id: string; quantity: number }>();

  if (resRows.results.length === 0) return;

  const stmts: D1PreparedStatement[] = [];
  for (const r of resRows.results) {
    stmts.push(
      db
        .prepare(
          `UPDATE inventory_reservations
           SET state = ?, updated_at = datetime('now')
           WHERE id = ? AND state = 'active'`
        )
        .bind(targetState, r.id),
      db
        .prepare(
          `UPDATE inventory_balances
           SET reserved = MAX(0, reserved - ?),
               version = version + 1,
               updated_at = datetime('now')
           WHERE tenant_id = ? AND location_id = ? AND variant_id = ?`
        )
        .bind(r.quantity, tenantId, r.location_id, r.variant_id)
    );
  }

  await db.batch(stmts);
}

const AdjustStockSchema = z.object({
  variantId: z.string().min(1),
  delta: z.number().int().refine((n) => n !== 0, 'Delta cannot be zero'),
  reason: z.string().min(2).max(120),
  referenceId: z.string().default('manual-adjustment'),
});

inventoryRoutes.post(
  '/admin/inventory-adjustments',
  requireRoles('tenant_admin', 'inventory_operator', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const auth = c.get('auth')!;
    const body = AdjustStockSchema.parse(await c.req.json());

    const balance = await c.env.DB.prepare(
      `SELECT id, location_id, on_hand, reserved
       FROM inventory_balances
       WHERE tenant_id = ? AND variant_id = ?
       LIMIT 1`
    )
      .bind(tenant.tenantId, body.variantId)
      .first<{ id: string; location_id: string; on_hand: number; reserved: number }>();

    if (!balance) {
      throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Inventory balance not found.', 404);
    }

    if (balance.on_hand + body.delta < balance.reserved) {
      throw new CommerceApiError(
        ERROR_CODES.CONFLICT,
        'Adjustment would reduce on-hand stock below active reservations.',
        409
      );
    }

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE inventory_balances
         SET on_hand = on_hand + ?, version = version + 1, updated_at = datetime('now')
         WHERE id = ? AND tenant_id = ?`
      ).bind(body.delta, balance.id, tenant.tenantId),
      c.env.DB.prepare(
        `INSERT INTO inventory_movements
         (id, tenant_id, location_id, variant_id, delta, reason, reference_id, actor)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        balance.location_id,
        body.variantId,
        body.delta,
        body.reason,
        body.referenceId,
        auth.actorId
      ),
      c.env.DB.prepare(
        `INSERT INTO audit_events
         (id, tenant_id, actor, action, target_type, target_id, summary_json, correlation_id)
         VALUES (?, ?, ?, 'inventory.adjusted', 'variant', ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        auth.actorId,
        body.variantId,
        JSON.stringify({ delta: body.delta, reason: body.reason }),
        c.get('correlationId')
      ),
    ]);

    return c.json({
      variantId: body.variantId,
      previousOnHand: balance.on_hand,
      newOnHand: balance.on_hand + body.delta,
    });
  }
);
