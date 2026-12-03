import { Hono } from 'hono';
import { z } from 'zod';
import {
  CommerceApiError,
  ERROR_CODES,
  computeDiscountPresentation,
  roundHalfUp,
  type PriceQuoteDTO,
  type QuoteLineDTO,
  type QuoteLineInput,
} from '@ecommerce/shared';
import { calculateTaxAndShipping } from '../adapters/tax-shipping.js';
import type { AppVariables, Env, TenantContext } from '../env.js';

export const pricingRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

interface VariantQuoteRow {
  variant_id: string;
  sku: string;
  product_name: string;
  variant_title: string;
  product_status: string;
  price_minor: number;
  list_price_minor: number | null;
  currency: string;
  on_hand: number | null;
  reserved: number | null;
  safety_stock: number | null;
}

interface PromoRow {
  code: string;
  discount_type: 'percentage' | 'fixed_minor';
  discount_value: number;
  min_subtotal_minor: number;
  max_discount_minor: number | null;
}

export async function buildAndPersistQuote(
  db: D1Database,
  tenant: TenantContext,
  items: QuoteLineInput[],
  fulfillmentMode: 'delivery' | 'pickup' = 'delivery',
  promoCode?: string | null,
  persist = true
): Promise<PriceQuoteDTO> {
  if (items.length === 0) {
    throw new CommerceApiError(
      ERROR_CODES.VALIDATION_FAILED,
      'Cannot calculate a price quote for empty items.',
      400
    );
  }

  const variantIds = items.map((i) => i.variantId);
  const placeholders = variantIds.map(() => '?').join(',');

  const rowsRes = await db
    .prepare(
      `SELECT v.id as variant_id, v.sku, p.name as product_name, v.title as variant_title,
              p.status as product_status, pr.price_minor, pr.list_price_minor, pr.currency,
              ib.on_hand, ib.reserved, ib.safety_stock
       FROM product_variants v
       JOIN products p ON p.tenant_id = v.tenant_id AND p.id = v.product_id
       JOIN price_lists pl ON pl.tenant_id = v.tenant_id AND pl.is_default = 1
       JOIN prices pr ON pr.tenant_id = v.tenant_id AND pr.price_list_id = pl.id AND pr.variant_id = v.id
       LEFT JOIN inventory_balances ib ON ib.tenant_id = v.tenant_id AND ib.variant_id = v.id
       WHERE v.tenant_id = ? AND v.id IN (${placeholders})`
    )
    .bind(tenant.tenantId, ...variantIds)
    .all<VariantQuoteRow>();

  const rowMap = new Map(rowsRes.results.map((r) => [r.variant_id, r]));
  const lines: QuoteLineDTO[] = [];
  let lineSubtotalMinor = 0;

  for (const item of items) {
    const row = rowMap.get(item.variantId);
    if (!row || row.product_status !== 'active') {
      throw new CommerceApiError(
        ERROR_CODES.ITEM_UNAVAILABLE,
        `Variant ${item.variantId} is unavailable for this storefront.`,
        400,
        { variantId: item.variantId }
      );
    }

    const atp = Math.max(0, (row.on_hand ?? 0) - (row.reserved ?? 0) - (row.safety_stock ?? 0));
    const disc = computeDiscountPresentation(
      row.price_minor,
      row.list_price_minor,
      tenant.config.storefront.allowDiscountDisplay
    );
    const lineSub = row.price_minor * item.quantity;
    lineSubtotalMinor += lineSub;

    lines.push({
      variantId: row.variant_id,
      sku: row.sku,
      productName: row.product_name,
      variantTitle: row.variant_title,
      quantity: item.quantity,
      unitPriceMinor: row.price_minor,
      listPriceMinor: disc.listPrice,
      discountAmountMinor: disc.discountAmount,
      discountPercent: disc.discountPercent,
      lineSubtotalMinor: lineSub,
      lineDiscountMinor: 0,
      lineTotalMinor: lineSub,
      availableToPromise: atp,
      inStock: atp >= item.quantity,
    });
  }

  let discountTotalMinor = 0;
  let normalizedPromo: string | null = null;

  if (promoCode && promoCode.trim().length > 0) {
    const code = promoCode.trim().toUpperCase();
    const promo = await db
      .prepare(
        `SELECT code, discount_type, discount_value, min_subtotal_minor, max_discount_minor
         FROM promotions
         WHERE tenant_id = ? AND code = ? AND is_active = 1
         LIMIT 1`
      )
      .bind(tenant.tenantId, code)
      .first<PromoRow>();

    if (!promo) {
      throw new CommerceApiError(
        ERROR_CODES.VALIDATION_FAILED,
        `Promo code "${code}" is invalid or inactive.`,
        400,
        { promoCode: code }
      );
    }

    if (lineSubtotalMinor < promo.min_subtotal_minor) {
      throw new CommerceApiError(
        ERROR_CODES.VALIDATION_FAILED,
        `Promo code "${code}" requires a minimum subtotal of ${promo.min_subtotal_minor} minor units.`,
        400,
        { promoCode: code, minSubtotalMinor: promo.min_subtotal_minor }
      );
    }

    normalizedPromo = promo.code;
    if (promo.discount_type === 'percentage') {
      discountTotalMinor = roundHalfUp((lineSubtotalMinor * promo.discount_value) / 100);
    } else {
      discountTotalMinor = promo.discount_value;
    }

    if (promo.max_discount_minor != null && discountTotalMinor > promo.max_discount_minor) {
      discountTotalMinor = promo.max_discount_minor;
    }
    discountTotalMinor = Math.min(discountTotalMinor, lineSubtotalMinor);
  }

  const taxableSubtotal = Math.max(0, lineSubtotalMinor - discountTotalMinor);
  const { taxTotalMinor, shippingTotalMinor } = calculateTaxAndShipping(
    taxableSubtotal,
    fulfillmentMode,
    tenant.config
  );
  const grandTotalMinor = taxableSubtotal + taxTotalMinor + shippingTotalMinor;

  const quoteId = `qt_${crypto.randomUUID().slice(0, 16)}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const quote: PriceQuoteDTO = {
    quoteId,
    tenantId: tenant.tenantId,
    currency: tenant.defaultCurrency,
    policyRevision: tenant.configRevision,
    promoCode: normalizedPromo,
    lines,
    lineSubtotalMinor,
    discountTotalMinor,
    taxTotalMinor,
    shippingTotalMinor,
    grandTotalMinor,
    expiresAt,
  };

  if (persist) {
    await db
      .prepare(
        `INSERT INTO price_quotes (id, tenant_id, currency, policy_revision, promo_code, quote_json, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        quoteId,
        tenant.tenantId,
        quote.currency,
        quote.policyRevision,
        normalizedPromo,
        JSON.stringify(quote),
        expiresAt
      )
      .run();
  }

  return quote;
}

const QuoteRequestSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1),
  fulfillmentMode: z.enum(['delivery', 'pickup']).default('delivery'),
  promoCode: z.string().optional().nullable(),
});

pricingRoutes.post('/price-quotes', async (c) => {
  const tenant = c.get('tenant');
  const body = QuoteRequestSchema.parse(await c.req.json());
  const quote = await buildAndPersistQuote(
    c.env.DB,
    tenant,
    body.items,
    body.fulfillmentMode,
    body.promoCode
  );
  return c.json(quote);
});
