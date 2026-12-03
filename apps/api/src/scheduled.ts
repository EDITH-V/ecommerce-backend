import type { Env } from './env.js';
import { releaseReservationsForCheckout } from './modules/inventory.js';

/**
 * Cloudflare Cron Trigger handler (runs every minute):
 * 1. Releases expired inventory reservations back to available-to-promise
 * 2. Marks abandoned checkout_attempts / pending_payment orders as expired/cancelled
 * 3. Processes pending outbox_events
 */
export async function runScheduledMaintenance(env: Env, nowIso = new Date().toISOString()): Promise<{
  expiredCheckouts: number;
  publishedOutboxEvents: number;
}> {
  const expiredRes = await env.DB.prepare(
    `SELECT DISTINCT tenant_id, checkout_id
     FROM inventory_reservations
     WHERE state = 'active' AND expires_at <= ?
     LIMIT 50`
  )
    .bind(nowIso)
    .all<{ tenant_id: string; checkout_id: string }>();

  let expiredCheckouts = 0;
  for (const row of expiredRes.results) {
    await releaseReservationsForCheckout(env.DB, row.tenant_id, row.checkout_id, 'expired');
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE checkout_attempts SET state = 'expired'
         WHERE tenant_id = ? AND id = ? AND state IN ('reserved', 'payment_initiated')`
      ).bind(row.tenant_id, row.checkout_id),
      env.DB.prepare(
        `UPDATE orders SET state = 'cancelled', updated_at = datetime('now')
         WHERE tenant_id = ? AND checkout_id = ? AND state = 'pending_payment'`
      ).bind(row.tenant_id, row.checkout_id),
    ]);
    expiredCheckouts++;
  }

  // Publish pending outbox events
  const outboxRes = await env.DB.prepare(
    `SELECT id FROM outbox_events WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50`
  ).all<{ id: string }>();

  let publishedOutboxEvents = 0;
  if (outboxRes.results.length > 0) {
    const stmts = outboxRes.results.map((evt) =>
      env.DB.prepare(
        `UPDATE outbox_events
         SET status = 'published', attempts = attempts + 1, published_at = datetime('now')
         WHERE id = ? AND status = 'pending'`
      ).bind(evt.id)
    );
    await env.DB.batch(stmts);
    publishedOutboxEvents = outboxRes.results.length;
  }

  return { expiredCheckouts, publishedOutboxEvents };
}
