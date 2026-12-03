import { Hono } from 'hono';
import { z } from 'zod';
import {
  CommerceApiError,
  ERROR_CODES,
  computeDiscountPresentation,
  type CartDTO,
  type CartItemDTO,
} from '@ecommerce/shared';
import { buildAndPersistQuote } from './pricing.js';
import type { AppVariables, Env, TenantContext } from '../env.js';

export const cartRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

interface CartRow {
  id: string;
  tenant_id: string;
  customer_id: string | null;
  currency: string;
  version: number;
  updated_at: string;
}

interface CartItemRow {
  variant_id: string;
  quantity: number;
  sku: string;
  product_id: string;
  product_name: string;
  variant_title: string;
  price_minor: number;
  list_price_minor: number | null;
  image_url: string | null;
  on_hand: number | null;
  reserved: number | null;
  safety_stock: number | null;
}

export async function loadCartDTO(
  db: D1Database,
  tenant: TenantContext,
  cartId: string,
  promoCode?: string
): Promise<CartDTO> {
  const cart = await db
    .prepare(
      `SELECT id, tenant_id, customer_id, currency, version, updated_at
       FROM carts
       WHERE tenant_id = ? AND id = ?
       LIMIT 1`
    )
    .bind(tenant.tenantId, cartId)
    .first<CartRow>();

  if (!cart) {
    throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Cart not found.', 404);
  }

  const itemsRes = await db
    .prepare(
      `SELECT ci.variant_id, ci.quantity, v.sku, p.id as product_id, p.name as product_name,
              v.title as variant_title, pr.price_minor, pr.list_price_minor,
              (SELECT url FROM product_media pm WHERE pm.tenant_id = p.tenant_id AND pm.product_id = p.id ORDER BY sort_order ASC LIMIT 1) as image_url,
              ib.on_hand, ib.reserved, ib.safety_stock
       FROM cart_items ci
       JOIN product_variants v ON v.tenant_id = ci.tenant_id AND v.id = ci.variant_id
       JOIN products p ON p.tenant_id = v.tenant_id AND p.id = v.product_id
       JOIN price_lists pl ON pl.tenant_id = v.tenant_id AND pl.is_default = 1
       JOIN prices pr ON pr.tenant_id = v.tenant_id AND pr.price_list_id = pl.id AND pr.variant_id = v.id
       LEFT JOIN inventory_balances ib ON ib.tenant_id = v.tenant_id AND ib.variant_id = v.id
       WHERE ci.tenant_id = ? AND ci.cart_id = ?
       ORDER BY ci.added_at ASC`
    )
    .bind(tenant.tenantId, cartId)
    .all<CartItemRow>();

  const items: CartItemDTO[] = itemsRes.results.map((r) => {
    const atp = Math.max(0, (r.on_hand ?? 0) - (r.reserved ?? 0) - (r.safety_stock ?? 0));
    const disc = computeDiscountPresentation(
      r.price_minor,
      r.list_price_minor,
      tenant.config.storefront.allowDiscountDisplay
    );
    return {
      variantId: r.variant_id,
      sku: r.sku,
      productId: r.product_id,
      productName: r.product_name,
      variantTitle: r.variant_title,
      imageUrl: r.image_url,
      quantity: r.quantity,
      unitPriceMinor: r.price_minor,
      listPriceMinor: disc.listPrice,
      discountPercent: disc.discountPercent,
      lineSubtotalMinor: r.price_minor * r.quantity,
      availableToPromise: atp,
    };
  });

  const quote =
    items.length > 0
      ? await buildAndPersistQuote(
          db,
          tenant,
          items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          'delivery',
          promoCode,
          false
        )
      : null;

  return {
    id: cart.id,
    tenantId: cart.tenant_id,
    customerId: cart.customer_id,
    currency: cart.currency,
    version: cart.version,
    items,
    quote,
    updatedAt: cart.updated_at,
  };
}

cartRoutes.post('/carts', async (c) => {
  const tenant = c.get('tenant');
  const auth = c.get('auth');
  const cartId = `cart_${crypto.randomUUID().slice(0, 16)}`;

  await c.env.DB.prepare(
    `INSERT INTO carts (id, tenant_id, customer_id, currency, version)
     VALUES (?, ?, ?, ?, 1)`
  )
    .bind(cartId, tenant.tenantId, auth?.actorId ?? null, tenant.defaultCurrency)
    .run();

  const dto = await loadCartDTO(c.env.DB, tenant, cartId);
  c.header('ETag', `"v${dto.version}"`);
  return c.json(dto, 201);
});

cartRoutes.get('/carts/:cartId', async (c) => {
  const tenant = c.get('tenant');
  const cartId = c.req.param('cartId');
  const promoCode = c.req.query('promoCode');
  const dto = await loadCartDTO(c.env.DB, tenant, cartId, promoCode);
  c.header('ETag', `"v${dto.version}"`);
  return c.json(dto);
});

const UpsertCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

cartRoutes.put('/carts/:cartId/items/:variantId', async (c) => {
  const tenant = c.get('tenant');
  const cartId = c.req.param('cartId');
  const variantId = c.req.param('variantId');
  const body = UpsertCartItemSchema.parse(await c.req.json());

  const cart = await c.env.DB.prepare(
    `SELECT id, version FROM carts WHERE tenant_id = ? AND id = ? LIMIT 1`
  )
    .bind(tenant.tenantId, cartId)
    .first<{ id: string; version: number }>();

  if (!cart) {
    throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Cart not found.', 404);
  }

  // Optimistic concurrency check via If-Match ETag (e.g., "v1")
  const ifMatch = c.req.header('If-Match');
  if (ifMatch) {
    const expectedVersion = Number(ifMatch.replace(/["v]/g, ''));
    if (Number.isFinite(expectedVersion) && expectedVersion !== cart.version) {
      throw new CommerceApiError(
        ERROR_CODES.CONFLICT,
        'Cart was modified concurrently. Please refresh and retry.',
        409,
        { currentVersion: cart.version }
      );
    }
  }

  // Verify variant belongs to this tenant & is active
  const variant = await c.env.DB.prepare(
    `SELECT v.id, p.status, ib.on_hand, ib.reserved, ib.safety_stock
     FROM product_variants v
     JOIN products p ON p.tenant_id = v.tenant_id AND p.id = v.product_id
     LEFT JOIN inventory_balances ib ON ib.tenant_id = v.tenant_id AND ib.variant_id = v.id
     WHERE v.tenant_id = ? AND v.id = ?
     LIMIT 1`
  )
    .bind(tenant.tenantId, variantId)
    .first<{
      id: string;
      status: string;
      on_hand: number | null;
      reserved: number | null;
      safety_stock: number | null;
    }>();

  if (!variant || variant.status !== 'active') {
    throw new CommerceApiError(ERROR_CODES.ITEM_UNAVAILABLE, 'Product variant is unavailable.', 400);
  }

  if (body.quantity > 0) {
    const atp = Math.max(
      0,
      (variant.on_hand ?? 0) - (variant.reserved ?? 0) - (variant.safety_stock ?? 0)
    );
    if (body.quantity > atp) {
      throw new CommerceApiError(
        ERROR_CODES.INSUFFICIENT_STOCK,
        `Requested quantity (${body.quantity}) exceeds available stock (${atp}).`,
        409,
        { variantId, availableToPromise: atp }
      );
    }
  }

  const stmts: D1PreparedStatement[] = [];
  if (body.quantity === 0) {
    stmts.push(
      c.env.DB.prepare(
        `DELETE FROM cart_items WHERE tenant_id = ? AND cart_id = ? AND variant_id = ?`
      ).bind(tenant.tenantId, cartId, variantId)
    );
  } else {
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO cart_items (id, tenant_id, cart_id, variant_id, quantity)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (tenant_id, cart_id, variant_id)
         DO UPDATE SET quantity = excluded.quantity`
      ).bind(crypto.randomUUID(), tenant.tenantId, cartId, variantId, body.quantity)
    );
  }

  stmts.push(
    c.env.DB.prepare(
      `UPDATE carts SET version = version + 1, updated_at = datetime('now')
       WHERE tenant_id = ? AND id = ? AND version = ?`
    ).bind(tenant.tenantId, cartId, cart.version)
  );

  await c.env.DB.batch(stmts);
  const dto = await loadCartDTO(c.env.DB, tenant, cartId);
  c.header('ETag', `"v${dto.version}"`);
  return c.json(dto);
});
