import { describe, expect, it } from 'vitest';
import { computeDiscountPresentation } from '@ecommerce/shared';
import { generateWebhookSignature } from '../src/adapters/payment.js';
import {
  decryptField,
  encryptField,
  signJwt,
  verifyHmacSha256,
  verifyJwt,
} from '../src/crypto/crypto.js';
import { createApp } from '../src/index.js';
import { runScheduledMaintenance } from '../src/scheduled.js';
import { createTestEnv } from './d1-shim.js';

const APPLE_KEY = 'sf_live_apple_accessories_01';
const TOYS_KEY = 'sf_live_playful_toys_02';

describe('Crypto & Money Primitives', () => {
  it('encrypts and decrypts PII using AES-256-GCM', async () => {
    const key = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';
    const secret = JSON.stringify({ fullName: 'Aarav', phone: '+919876543210' });
    const encrypted = await encryptField(secret, key);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain('Aarav');
    const decrypted = await decryptField(encrypted, key);
    expect(decrypted).toBe(secret);
  });

  it('signs and verifies JWTs and HMAC webhook signatures', async () => {
    const token = await signJwt({ sub: 'u1', tid: 't_apple_acc', role: 'tenant_admin' }, 'secret-32-chars-minimum-1234567890');
    const claims = await verifyJwt(token, 'secret-32-chars-minimum-1234567890');
    expect(claims?.tid).toBe('t_apple_acc');

    const sig = await generateWebhookSignature('{"ok":true}', 'whsec');
    expect(await verifyHmacSha256('{"ok":true}', sig, 'whsec')).toBe(true);
    expect(await verifyHmacSha256('{"ok":false}', sig, 'whsec')).toBe(false);
  });

  it('calculates MRP discount percentage accurately without inventing discounts', () => {
    expect(computeDiscountPresentation(429900, 490000, true)).toEqual({
      listPrice: 490000,
      discountAmount: 60100,
      discountPercent: 12,
    });
    expect(computeDiscountPresentation(490000, null, true)).toEqual({
      listPrice: null,
      discountAmount: 0,
      discountPercent: 0,
    });
  });
});

describe('Multi-Tenant Isolation, Concurrency & E2E Commerce Flow', () => {
  it('isolates products, carts, and orders between apple-accessories and playful-toys', async () => {
    const env = createTestEnv();
    const app = createApp();

    // Apple storefront sees Apple products, not Toys
    const appleRes = await app.request(
      '/v1/products',
      { headers: { 'X-Storefront-Key': APPLE_KEY } },
      env
    );
    expect(appleRes.status).toBe(200);
    const appleData = (await appleRes.json()) as { items: Array<{ id: string }> };
    expect(appleData.items.some((p) => p.id === 'prod_magsafe_case')).toBe(true);
    expect(appleData.items.some((p) => p.id === 'prod_toy_blocks')).toBe(false);

    // Toys storefront cannot read Apple product by ID
    const crossRes = await app.request(
      '/v1/products/prod_magsafe_case',
      { headers: { 'X-Storefront-Key': TOYS_KEY } },
      env
    );
    expect(crossRes.status).toBe(404);

    // Cross-tenant JWT is rejected with 403
    const appleToken = await signJwt(
      { sub: 'u_admin', tid: 't_apple_acc', role: 'tenant_admin' },
      env.JWT_SECRET
    );
    const adminCrossRes = await app.request(
      '/v1/admin/orders',
      {
        headers: {
          'X-Storefront-Key': TOYS_KEY,
          Authorization: `Bearer ${appleToken}`,
        },
      },
      env
    );
    expect(adminCrossRes.status).toBe(403);
  });

  it('completes full checkout -> payment -> webhook -> order confirmation with idempotency & ETag', async () => {
    const env = createTestEnv();
    const app = createApp();

    // 1. Create cart
    const cartRes = await app.request(
      '/v1/carts',
      { method: 'POST', headers: { 'X-Storefront-Key': APPLE_KEY } },
      env
    );
    expect(cartRes.status).toBe(201);
    const cart = (await cartRes.json()) as { id: string; version: number };

    // 2. Add item with ETag
    const addRes = await app.request(
      `/v1/carts/${cart.id}/items/var_case_blk_16p`,
      {
        method: 'PUT',
        headers: {
          'X-Storefront-Key': APPLE_KEY,
          'Content-Type': 'application/json',
          'If-Match': `"v${cart.version}"`,
        },
        body: JSON.stringify({ quantity: 1 }),
      },
      env
    );
    expect(addRes.status).toBe(200);

    // Stale ETag fails with 409 CONFLICT
    const staleRes = await app.request(
      `/v1/carts/${cart.id}/items/var_case_blk_16p`,
      {
        method: 'PUT',
        headers: {
          'X-Storefront-Key': APPLE_KEY,
          'Content-Type': 'application/json',
          'If-Match': `"v${cart.version}"`,
        },
        body: JSON.stringify({ quantity: 2 }),
      },
      env
    );
    expect(staleRes.status).toBe(409);

    // 3. Checkout with Idempotency-Key
    const checkoutPayload = JSON.stringify({
      cartId: cart.id,
      fulfillmentMode: 'delivery',
      promoCode: 'APPLE10',
      address: {
        fullName: 'Aarav Sharma',
        phone: '+919876543210',
        email: 'aarav@example.in',
        line1: '42 Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'IN',
      },
    });

    const chk1 = await app.request(
      '/v1/checkouts',
      {
        method: 'POST',
        headers: {
          'X-Storefront-Key': APPLE_KEY,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-chk-001',
        },
        body: checkoutPayload,
      },
      env
    );
    expect(chk1.status).toBe(201);
    const chkData = (await chk1.json()) as { checkoutId: string; orderId: string };

    // Replay same Idempotency-Key returns same checkoutId
    const chk2 = await app.request(
      '/v1/checkouts',
      {
        method: 'POST',
        headers: {
          'X-Storefront-Key': APPLE_KEY,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-chk-001',
        },
        body: checkoutPayload,
      },
      env
    );
    expect(chk2.status).toBe(201);
    expect(((await chk2.json()) as { checkoutId: string }).checkoutId).toBe(chkData.checkoutId);

    // Different payload with same Idempotency-Key returns 409 IDEMPOTENCY_CONFLICT
    const chkConflict = await app.request(
      '/v1/checkouts',
      {
        method: 'POST',
        headers: {
          'X-Storefront-Key': APPLE_KEY,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-chk-001',
        },
        body: JSON.stringify({ ...JSON.parse(checkoutPayload), fulfillmentMode: 'pickup' }),
      },
      env
    );
    expect(chkConflict.status).toBe(409);

    // 4. Initiate Payment
    const payRes = await app.request(
      `/v1/checkouts/${chkData.checkoutId}/payment`,
      {
        method: 'POST',
        headers: {
          'X-Storefront-Key': APPLE_KEY,
          'Idempotency-Key': 'idem-pay-001',
        },
      },
      env
    );
    expect(payRes.status).toBe(201);
    const payData = (await payRes.json()) as { provider: string; providerReference: string };

    // 5. Webhook with invalid signature is rejected
    const badWh = await app.request(
      `/v1/webhooks/${payData.provider}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': 'deadbeef' },
        body: JSON.stringify({
          eventId: 'evt_1',
          eventType: 'payment.captured',
          providerReference: payData.providerReference,
        }),
      },
      env
    );
    expect(badWh.status).toBe(403);

    // 6. Valid signed webhook confirms order & commits stock
    const whBody = JSON.stringify({
      eventId: 'evt_1',
      eventType: 'payment.captured',
      providerReference: payData.providerReference,
    });
    const sig = await generateWebhookSignature(whBody, env.WEBHOOK_SECRET);
    const goodWh = await app.request(
      `/v1/webhooks/${payData.provider}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': sig },
        body: whBody,
      },
      env
    );
    expect(goodWh.status).toBe(200);
    expect(((await goodWh.json()) as { deduplicated: boolean }).deduplicated).toBe(false);

    // Duplicate webhook is deduplicated
    const dupWh = await app.request(
      `/v1/webhooks/${payData.provider}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': sig },
        body: whBody,
      },
      env
    );
    expect(((await dupWh.json()) as { deduplicated: boolean }).deduplicated).toBe(true);

    // 7. Order is confirmed and address is decrypted cleanly
    const orderRes = await app.request(
      `/v1/orders/${chkData.orderId}`,
      { headers: { 'X-Storefront-Key': APPLE_KEY } },
      env
    );
    expect(orderRes.status).toBe(200);
    const order = (await orderRes.json()) as { state: string; address: { fullName: string } };
    expect(order.state).toBe('confirmed');
    expect(order.address.fullName).toBe('Aarav Sharma');
  });

  it('prevents oversell on simultaneous checkout for final unit of stock', async () => {
    const env = createTestEnv();
    const app = createApp();

    // Set var_watch_nat to exact 1 available unit (on_hand = 1, safety_stock = 0)
    await env.DB.prepare(
      `UPDATE inventory_balances SET on_hand = 1, reserved = 0, safety_stock = 0
       WHERE tenant_id = 't_apple_acc' AND variant_id = 'var_watch_nat'`
    ).run();

    // Create two separate carts each holding 1 unit
    const [c1Res, c2Res] = await Promise.all([
      app.request('/v1/carts', { method: 'POST', headers: { 'X-Storefront-Key': APPLE_KEY } }, env),
      app.request('/v1/carts', { method: 'POST', headers: { 'X-Storefront-Key': APPLE_KEY } }, env),
    ]);
    const c1 = (await c1Res.json()) as { id: string };
    const c2 = (await c2Res.json()) as { id: string };

    await Promise.all([
      app.request(
        `/v1/carts/${c1.id}/items/var_watch_nat`,
        {
          method: 'PUT',
          headers: { 'X-Storefront-Key': APPLE_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantity: 1 }),
        },
        env
      ),
      app.request(
        `/v1/carts/${c2.id}/items/var_watch_nat`,
        {
          method: 'PUT',
          headers: { 'X-Storefront-Key': APPLE_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantity: 1 }),
        },
        env
      ),
    ]);

    const addr = {
      fullName: 'Buyer',
      phone: '+919999999999',
      email: 'buyer@example.in',
      line1: '1 MG Road',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      country: 'IN',
    };

    // Fire simultaneous checkouts!
    const [r1, r2] = await Promise.all([
      app.request(
        '/v1/checkouts',
        {
          method: 'POST',
          headers: {
            'X-Storefront-Key': APPLE_KEY,
            'Content-Type': 'application/json',
            'Idempotency-Key': 'race-1',
          },
          body: JSON.stringify({ cartId: c1.id, fulfillmentMode: 'delivery', address: addr }),
        },
        env
      ),
      app.request(
        '/v1/checkouts',
        {
          method: 'POST',
          headers: {
            'X-Storefront-Key': APPLE_KEY,
            'Content-Type': 'application/json',
            'Idempotency-Key': 'race-2',
          },
          body: JSON.stringify({ cartId: c2.id, fulfillmentMode: 'delivery', address: addr }),
        },
        env
      ),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    // Verify cron expiration releases stock back to available
    const futureIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const cronRes = await runScheduledMaintenance(env, futureIso);
    expect(cronRes.expiredCheckouts).toBe(1);

    const bal = await env.DB.prepare(
      `SELECT on_hand, reserved FROM inventory_balances WHERE tenant_id = 't_apple_acc' AND variant_id = 'var_watch_nat'`
    ).first<{ on_hand: number; reserved: number }>();
    expect(bal).toEqual({ on_hand: 1, reserved: 0 });
  });
});
