import { Hono } from 'hono';
import { z } from 'zod';
import {
  CommerceApiError,
  ERROR_CODES,
  type AddressInput,
  type CheckoutDTO,
  type OrderDTO,
  type OrderLineDTO,
  type OrderState,
  type PaymentAttemptDTO,
} from '@ecommerce/shared';
import { getPaymentAdapter } from '../adapters/payment.js';
import { decryptField, encryptField, verifyHmacSha256 } from '../crypto/crypto.js';
import { checkIdempotency, saveIdempotency } from '../middleware/idempotency.js';
import {
  commitReservationsForCheckout,
  releaseReservationsForCheckout,
  reserveStockAtomically,
} from './inventory.js';
import { buildAndPersistQuote } from './pricing.js';
import type { AppVariables, Env } from '../env.js';

export const checkoutRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();
export const webhookRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const AddressSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(24),
  email: z.string().email(),
  line1: z.string().min(3).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  postalCode: z.string().min(3).max(20),
  country: z.string().min(2).max(60).default('IN'),
});

const CheckoutSchema = z.object({
  cartId: z.string().min(1),
  fulfillmentMode: z.enum(['delivery', 'pickup']).default('delivery'),
  address: AddressSchema,
  promoCode: z.string().optional(),
  expectedGrandTotalMinor: z.number().int().optional(),
});

checkoutRoutes.post('/checkouts', async (c) => {
  const tenant = c.get('tenant');
  const auth = c.get('auth');
  const idempotencyKey = c.req.header('Idempotency-Key')?.trim();
  if (!idempotencyKey) {
    throw new CommerceApiError(
      ERROR_CODES.VALIDATION_FAILED,
      'Idempotency-Key header is required for checkout.',
      400
    );
  }

  const rawBody = await c.req.text();
  const idem = await checkIdempotency(
    c.env.DB,
    tenant.tenantId,
    'checkout:create',
    idempotencyKey,
    rawBody
  );
  if (idem.hit) {
    return c.json(idem.body, idem.status as 201);
  }

  const body = CheckoutSchema.parse(JSON.parse(rawBody));

  if (!tenant.config.commerce.fulfillmentModes.includes(body.fulfillmentMode)) {
    throw new CommerceApiError(
      ERROR_CODES.VALIDATION_FAILED,
      `Fulfillment mode "${body.fulfillmentMode}" is not enabled for this storefront.`,
      400
    );
  }

  // Load cart items
  const cart = await c.env.DB.prepare(
    `SELECT id FROM carts WHERE tenant_id = ? AND id = ? LIMIT 1`
  )
    .bind(tenant.tenantId, body.cartId)
    .first<{ id: string }>();

  if (!cart) {
    throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Cart not found.', 404);
  }

  const cartItemsRes = await c.env.DB.prepare(
    `SELECT variant_id, quantity FROM cart_items WHERE tenant_id = ? AND cart_id = ?`
  )
    .bind(tenant.tenantId, body.cartId)
    .all<{ variant_id: string; quantity: number }>();

  if (cartItemsRes.results.length === 0) {
    throw new CommerceApiError(ERROR_CODES.VALIDATION_FAILED, 'Cart is empty.', 400);
  }

  const quoteInputs = cartItemsRes.results.map((r) => ({
    variantId: r.variant_id,
    quantity: r.quantity,
  }));

  // Authoritative server requote
  const quote = await buildAndPersistQuote(
    c.env.DB,
    tenant,
    quoteInputs,
    body.fulfillmentMode,
    body.promoCode,
    true
  );

  // Surface price change if client expected a different total
  if (
    body.expectedGrandTotalMinor != null &&
    body.expectedGrandTotalMinor !== quote.grandTotalMinor
  ) {
    throw new CommerceApiError(
      ERROR_CODES.PRICE_CHANGED,
      'Cart total changed during checkout revalidation. Please review and confirm.',
      409,
      {
        expectedGrandTotalMinor: body.expectedGrandTotalMinor,
        actualGrandTotalMinor: quote.grandTotalMinor,
        quote,
      }
    );
  }

  const checkoutId = `chk_${crypto.randomUUID().slice(0, 16)}`;
  const orderId = `ord_${crypto.randomUUID().slice(0, 16)}`;
  const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${checkoutId.slice(4, 8).toUpperCase()}`;

  // Atomic stock reservation via Durable Object + D1
  const reservationExpiresAt = await reserveStockAtomically(
    c.env,
    tenant.tenantId,
    checkoutId,
    quoteInputs,
    tenant.config.commerce.reservationTtlSeconds
  );

  // Encrypt PII address at rest with AES-256-GCM
  const encryptedAddress = await encryptField(
    JSON.stringify(body.address),
    c.env.ENCRYPTION_KEY_BASE64
  );

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO checkout_attempts
       (id, tenant_id, cart_id, quote_id, idempotency_key, state, expires_at)
       VALUES (?, ?, ?, ?, ?, 'reserved', ?)`
    ).bind(
      checkoutId,
      tenant.tenantId,
      body.cartId,
      quote.quoteId,
      idempotencyKey,
      reservationExpiresAt
    ),
    c.env.DB.prepare(
      `INSERT INTO orders
       (id, tenant_id, order_number, checkout_id, customer_id, state, fulfillment_mode, currency,
        line_subtotal_minor, discount_total_minor, tax_total_minor, shipping_total_minor,
        grand_total_minor, policy_revision, encrypted_address, correlation_id)
       VALUES (?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      orderId,
      tenant.tenantId,
      orderNumber,
      checkoutId,
      auth?.actorId ?? null,
      body.fulfillmentMode,
      quote.currency,
      quote.lineSubtotalMinor,
      quote.discountTotalMinor,
      quote.taxTotalMinor,
      quote.shippingTotalMinor,
      quote.grandTotalMinor,
      quote.policyRevision,
      encryptedAddress,
      c.get('correlationId')
    ),
    ...quote.lines.map((line) =>
      c.env.DB.prepare(
        `INSERT INTO order_lines
         (id, tenant_id, order_id, variant_id, sku, product_name, variant_title,
          quantity, unit_price_minor, list_price_minor, discount_total_minor, line_total_minor)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        orderId,
        line.variantId,
        line.sku,
        line.productName,
        line.variantTitle,
        line.quantity,
        line.unitPriceMinor,
        line.listPriceMinor,
        line.lineDiscountMinor,
        line.lineTotalMinor
      )
    ),
    c.env.DB.prepare(
      `INSERT INTO outbox_events (id, tenant_id, aggregate_type, aggregate_id, event_type, payload_json)
       VALUES (?, ?, 'order', ?, 'order.created', ?)`
    ).bind(
      crypto.randomUUID(),
      tenant.tenantId,
      orderId,
      JSON.stringify({ orderId, orderNumber, grandTotalMinor: quote.grandTotalMinor })
    ),
    c.env.DB.prepare(
      `INSERT INTO audit_events (id, tenant_id, actor, action, target_type, target_id, summary_json, correlation_id)
       VALUES (?, ?, ?, 'order.created', 'order', ?, ?, ?)`
    ).bind(
      crypto.randomUUID(),
      tenant.tenantId,
      auth?.actorId ?? 'guest',
      orderId,
      JSON.stringify({ orderNumber, checkoutId, grandTotalMinor: quote.grandTotalMinor }),
      c.get('correlationId')
    ),
    // Clear cart items after successful reservation & order creation
    c.env.DB.prepare(`DELETE FROM cart_items WHERE tenant_id = ? AND cart_id = ?`).bind(
      tenant.tenantId,
      body.cartId
    ),
  ];

  await c.env.DB.batch(stmts);

  const response: CheckoutDTO = {
    checkoutId,
    orderId,
    orderNumber,
    state: 'reserved',
    orderState: 'pending_payment',
    currency: quote.currency,
    grandTotalMinor: quote.grandTotalMinor,
    reservationExpiresAt,
    quote,
  };

  await saveIdempotency(
    c.env.DB,
    tenant.tenantId,
    'checkout:create',
    idempotencyKey,
    idem.requestHash,
    201,
    response
  );

  return c.json(response, 201);
});

checkoutRoutes.post('/checkouts/:checkoutId/payment', async (c) => {
  const tenant = c.get('tenant');
  const checkoutId = c.req.param('checkoutId');
  const idempotencyKey = c.req.header('Idempotency-Key')?.trim();
  if (!idempotencyKey) {
    throw new CommerceApiError(
      ERROR_CODES.VALIDATION_FAILED,
      'Idempotency-Key header is required to initiate payment.',
      400
    );
  }

  const rawBody = (await c.req.text()) || '{}';
  const idem = await checkIdempotency(
    c.env.DB,
    tenant.tenantId,
    `payment:${checkoutId}`,
    idempotencyKey,
    rawBody
  );
  if (idem.hit) {
    return c.json(idem.body, idem.status as 201);
  }

  const order = await c.env.DB.prepare(
    `SELECT o.id, o.order_number, o.grand_total_minor, o.currency, o.state, c.expires_at
     FROM orders o
     JOIN checkout_attempts c ON c.tenant_id = o.tenant_id AND c.id = o.checkout_id
     WHERE o.tenant_id = ? AND o.checkout_id = ?
     LIMIT 1`
  )
    .bind(tenant.tenantId, checkoutId)
    .first<{
      id: string;
      order_number: string;
      grand_total_minor: number;
      currency: string;
      state: string;
      expires_at: string;
    }>();

  if (!order) {
    throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Checkout not found.', 404);
  }

  if (order.state !== 'pending_payment') {
    throw new CommerceApiError(
      ERROR_CODES.CONFLICT,
      `Cannot initiate payment for order in state "${order.state}".`,
      409
    );
  }

  if (new Date(order.expires_at).getTime() < Date.now()) {
    throw new CommerceApiError(
      ERROR_CODES.QUOTE_EXPIRED,
      'Checkout reservation has expired. Please start a new checkout.',
      410
    );
  }

  const adapter = getPaymentAdapter(tenant.config.integrations.paymentProvider);
  const initRes = await adapter.initiatePayment({
    tenantId: tenant.tenantId,
    orderId: order.id,
    orderNumber: order.order_number,
    checkoutId,
    amountMinor: order.grand_total_minor,
    currency: order.currency,
    idempotencyKey,
  });

  const paymentAttemptId = `pay_${crypto.randomUUID().slice(0, 14)}`;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO payment_attempts
       (id, tenant_id, checkout_id, order_id, provider, provider_reference, idempotency_key,
        amount_minor, currency, state, client_payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      paymentAttemptId,
      tenant.tenantId,
      checkoutId,
      order.id,
      initRes.provider,
      initRes.providerReference,
      idempotencyKey,
      order.grand_total_minor,
      order.currency,
      initRes.state,
      JSON.stringify(initRes.clientPayload)
    ),
    c.env.DB.prepare(
      `UPDATE checkout_attempts SET state = 'payment_initiated'
       WHERE tenant_id = ? AND id = ?`
    ).bind(tenant.tenantId, checkoutId),
  ]);

  const response: PaymentAttemptDTO = {
    paymentAttemptId,
    checkoutId,
    orderId: order.id,
    provider: initRes.provider,
    providerReference: initRes.providerReference,
    amountMinor: order.grand_total_minor,
    currency: order.currency,
    state: initRes.state,
    clientPayload: initRes.clientPayload,
  };

  await saveIdempotency(
    c.env.DB,
    tenant.tenantId,
    `payment:${checkoutId}`,
    idempotencyKey,
    idem.requestHash,
    201,
    response
  );

  return c.json(response, 201);
});

const WebhookPayloadSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.enum(['payment.captured', 'payment.failed']),
  providerReference: z.string().min(1),
});

webhookRoutes.post('/webhooks/:provider', async (c) => {
  const provider = c.req.param('provider');
  const signature = c.req.header('X-Webhook-Signature')?.trim() || '';
  const rawBody = await c.req.text();

  const validSig = await verifyHmacSha256(rawBody, signature, c.env.WEBHOOK_SECRET);
  if (!validSig) {
    throw new CommerceApiError(
      ERROR_CODES.FORBIDDEN,
      'Invalid webhook signature.',
      403,
      undefined,
      c.get('correlationId')
    );
  }

  const payload = WebhookPayloadSchema.parse(JSON.parse(rawBody));

  // Deduplicate by (provider, provider_event_id)
  const existingEvent = await c.env.DB.prepare(
    `SELECT id FROM webhook_events_received WHERE provider = ? AND provider_event_id = ? LIMIT 1`
  )
    .bind(provider, payload.eventId)
    .first<{ id: string }>();

  if (existingEvent) {
    return c.json({ received: true, deduplicated: true });
  }

  const payment = await c.env.DB.prepare(
    `SELECT id, tenant_id, checkout_id, order_id, state
     FROM payment_attempts
     WHERE provider = ? AND provider_reference = ?
     LIMIT 1`
  )
    .bind(provider, payload.providerReference)
    .first<{
      id: string;
      tenant_id: string;
      checkout_id: string;
      order_id: string;
      state: string;
    }>();

  if (!payment) {
    throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Payment reference not found.', 404);
  }

  await c.env.DB.prepare(
    `INSERT INTO webhook_events_received (id, provider, provider_event_id, tenant_id, payload_json)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), provider, payload.eventId, payment.tenant_id, rawBody)
    .run();

  if (payload.eventType === 'payment.captured') {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE payment_attempts SET state = 'captured', updated_at = datetime('now')
         WHERE id = ? AND tenant_id = ?`
      ).bind(payment.id, payment.tenant_id),
      c.env.DB.prepare(
        `UPDATE orders SET state = 'confirmed', updated_at = datetime('now')
         WHERE id = ? AND tenant_id = ? AND state = 'pending_payment'`
      ).bind(payment.order_id, payment.tenant_id),
      c.env.DB.prepare(
        `UPDATE checkout_attempts SET state = 'completed'
         WHERE id = ? AND tenant_id = ?`
      ).bind(payment.checkout_id, payment.tenant_id),
      c.env.DB.prepare(
        `INSERT INTO outbox_events (id, tenant_id, aggregate_type, aggregate_id, event_type, payload_json)
         VALUES (?, ?, 'order', ?, 'order.confirmed', ?)`
      ).bind(
        crypto.randomUUID(),
        payment.tenant_id,
        payment.order_id,
        JSON.stringify({ orderId: payment.order_id, provider, eventId: payload.eventId })
      ),
    ]);

    await commitReservationsForCheckout(
      c.env.DB,
      payment.tenant_id,
      payment.checkout_id,
      payment.order_id
    );
  } else if (payload.eventType === 'payment.failed') {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE payment_attempts SET state = 'failed', updated_at = datetime('now')
         WHERE id = ? AND tenant_id = ?`
      ).bind(payment.id, payment.tenant_id),
      c.env.DB.prepare(
        `UPDATE orders SET state = 'payment_failed', updated_at = datetime('now')
         WHERE id = ? AND tenant_id = ? AND state = 'pending_payment'`
      ).bind(payment.order_id, payment.tenant_id),
      c.env.DB.prepare(
        `UPDATE checkout_attempts SET state = 'failed'
         WHERE id = ? AND tenant_id = ?`
      ).bind(payment.checkout_id, payment.tenant_id),
    ]);

    await releaseReservationsForCheckout(c.env.DB, payment.tenant_id, payment.checkout_id, 'released');
  }

  return c.json({ received: true, deduplicated: false });
});

checkoutRoutes.get('/orders/:orderId', async (c) => {
  const tenant = c.get('tenant');
  const orderId = c.req.param('orderId');

  const order = await c.env.DB.prepare(
    `SELECT id, order_number, tenant_id, state, fulfillment_mode, currency,
            line_subtotal_minor, discount_total_minor, tax_total_minor,
            shipping_total_minor, grand_total_minor, policy_revision,
            encrypted_address, created_at, updated_at
     FROM orders
     WHERE tenant_id = ? AND (id = ? OR order_number = ?)
     LIMIT 1`
  )
    .bind(tenant.tenantId, orderId, orderId)
    .first<{
      id: string;
      order_number: string;
      tenant_id: string;
      state: OrderState;
      fulfillment_mode: 'delivery' | 'pickup';
      currency: string;
      line_subtotal_minor: number;
      discount_total_minor: number;
      tax_total_minor: number;
      shipping_total_minor: number;
      grand_total_minor: number;
      policy_revision: number;
      encrypted_address: string;
      created_at: string;
      updated_at: string;
    }>();

  if (!order) {
    throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Order not found.', 404);
  }

  const [linesRes, paymentRow, decryptedAddr] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, variant_id, sku, product_name, variant_title, quantity,
              unit_price_minor, list_price_minor, discount_total_minor, line_total_minor
       FROM order_lines
       WHERE tenant_id = ? AND order_id = ?`
    )
      .bind(tenant.tenantId, order.id)
      .all<{
        id: string;
        variant_id: string;
        sku: string;
        product_name: string;
        variant_title: string;
        quantity: number;
        unit_price_minor: number;
        list_price_minor: number | null;
        discount_total_minor: number;
        line_total_minor: number;
      }>(),
    c.env.DB.prepare(
      `SELECT state FROM payment_attempts WHERE tenant_id = ? AND order_id = ? ORDER BY created_at DESC LIMIT 1`
    )
      .bind(tenant.tenantId, order.id)
      .first<{ state: string }>(),
    decryptField(order.encrypted_address, c.env.ENCRYPTION_KEY_BASE64),
  ]);

  const lines: OrderLineDTO[] = linesRes.results.map((l) => ({
    id: l.id,
    variantId: l.variant_id,
    sku: l.sku,
    productName: l.product_name,
    variantTitle: l.variant_title,
    quantity: l.quantity,
    unitPriceMinor: l.unit_price_minor,
    listPriceMinor: l.list_price_minor,
    discountTotalMinor: l.discount_total_minor,
    lineTotalMinor: l.line_total_minor,
  }));

  const dto: OrderDTO = {
    id: order.id,
    orderNumber: order.order_number,
    tenantId: order.tenant_id,
    state: order.state,
    fulfillmentMode: order.fulfillment_mode,
    currency: order.currency,
    lineSubtotalMinor: order.line_subtotal_minor,
    discountTotalMinor: order.discount_total_minor,
    taxTotalMinor: order.tax_total_minor,
    shippingTotalMinor: order.shipping_total_minor,
    grandTotalMinor: order.grand_total_minor,
    policyRevision: order.policy_revision,
    address: JSON.parse(decryptedAddr) as AddressInput,
    lines,
    paymentState: paymentRow?.state ?? null,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
  };

  return c.json(dto);
});
