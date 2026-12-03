import { Hono } from 'hono';
import { z } from 'zod';
import {
  CommerceApiError,
  ERROR_CODES,
  computeDiscountPresentation,
  type PaginatedProductsDTO,
  type ProductDTO,
} from '@ecommerce/shared';
import { requireRoles } from '../middleware/auth.js';
import type { AppVariables, Env } from '../env.js';

export const catalogRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

interface ProductRow {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  brand: string;
  status: 'active' | 'draft' | 'archived';
  attributes_json: string;
}

interface VariantRow {
  id: string;
  product_id: string;
  sku: string;
  title: string;
  options_json: string;
  unit: string;
  price_minor: number;
  list_price_minor: number | null;
  currency: string;
  on_hand: number | null;
  reserved: number | null;
  safety_stock: number | null;
}

interface MediaRow {
  id: string;
  product_id: string;
  url: string;
  alt_text: string;
  sort_order: number;
  media_type?: 'image' | 'video';
}

async function hydrateProducts(
  db: D1Database,
  tenantId: string,
  productRows: ProductRow[],
  allowDiscountDisplay: boolean
): Promise<ProductDTO[]> {
  if (productRows.length === 0) return [];

  const productIds = productRows.map((p) => p.id);
  const placeholders = productIds.map(() => '?').join(',');

  const [variantsRes, mediaRes] = await Promise.all([
    db
      .prepare(
        `SELECT v.id, v.product_id, v.sku, v.title, v.options_json, v.unit,
                pr.price_minor, pr.list_price_minor, pr.currency,
                ib.on_hand, ib.reserved, ib.safety_stock
         FROM product_variants v
         JOIN price_lists pl ON pl.tenant_id = v.tenant_id AND pl.is_default = 1
         JOIN prices pr ON pr.tenant_id = v.tenant_id AND pr.price_list_id = pl.id AND pr.variant_id = v.id
         LEFT JOIN inventory_balances ib ON ib.tenant_id = v.tenant_id AND ib.variant_id = v.id
         WHERE v.tenant_id = ? AND v.product_id IN (${placeholders})
         ORDER BY v.created_at ASC`
      )
      .bind(tenantId, ...productIds)
      .all<VariantRow>(),
    db
      .prepare(
        `SELECT id, product_id, url, alt_text, sort_order, media_type
         FROM product_media
         WHERE tenant_id = ? AND product_id IN (${placeholders})
         ORDER BY sort_order ASC`
      )
      .bind(tenantId, ...productIds)
      .all<MediaRow>(),
  ]);

  const variantsByProduct = new Map<string, VariantRow[]>();
  for (const v of variantsRes.results) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push(v);
    variantsByProduct.set(v.product_id, list);
  }

  const mediaByProduct = new Map<string, MediaRow[]>();
  for (const m of mediaRes.results) {
    const list = mediaByProduct.get(m.product_id) ?? [];
    list.push(m);
    mediaByProduct.set(m.product_id, list);
  }

  return productRows.map((p) => {
    const variants = (variantsByProduct.get(p.id) ?? []).map((v) => {
      const atp = Math.max(0, (v.on_hand ?? 0) - (v.reserved ?? 0) - (v.safety_stock ?? 0));
      const disc = computeDiscountPresentation(
        v.price_minor,
        v.list_price_minor,
        allowDiscountDisplay
      );
      return {
        id: v.id,
        sku: v.sku,
        title: v.title,
        options: JSON.parse(v.options_json) as Record<string, string>,
        unit: v.unit,
        priceMinor: v.price_minor,
        listPriceMinor: disc.listPrice,
        discountAmountMinor: disc.discountAmount,
        discountPercent: disc.discountPercent,
        currency: v.currency,
        availableToPromise: atp,
        inStock: atp > 0,
      };
    });

    const media = (mediaByProduct.get(p.id) ?? []).map((m) => ({
      id: m.id,
      url: m.url,
      altText: m.alt_text,
      sortOrder: m.sort_order,
      mediaType: (m.media_type ?? 'image') as 'image' | 'video',
    }));

    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      slug: p.slug,
      description: p.description,
      category: p.category,
      brand: p.brand,
      status: p.status,
      attributes: JSON.parse(p.attributes_json) as Record<string, unknown>,
      media,
      variants,
    };
  });
}

catalogRoutes.get('/products', async (c) => {
  const tenant = c.get('tenant');
  const category = c.req.query('category')?.trim();
  const q = c.req.query('q')?.trim();
  const cursor = c.req.query('cursor')?.trim();
  const limitRaw = Number(c.req.query('limit') ?? '20');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, limitRaw), 50) : 20;

  const conditions: string[] = [`tenant_id = ?`, `status = 'active'`];
  const params: unknown[] = [tenant.tenantId];

  if (category && category.toLowerCase() !== 'all') {
    conditions.push(`category = ?`);
    params.push(category);
  }
  if (q) {
    conditions.push(`(name LIKE ? OR description LIKE ? OR brand LIKE ?)`);
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (cursor) {
    conditions.push(`id > ?`);
    params.push(cursor);
  }

  const whereSql = conditions.join(' AND ');
  const countRow = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM products WHERE ${whereSql}`)
    .bind(...params)
    .first<{ cnt: number }>();

  const rowsRes = await c.env.DB.prepare(
    `SELECT id, sku, slug, name, description, category, brand, status, attributes_json
     FROM products
     WHERE ${whereSql}
     ORDER BY id ASC
     LIMIT ?`
  )
    .bind(...params, limit + 1)
    .all<ProductRow>();

  const hasMore = rowsRes.results.length > limit;
  const sliced = hasMore ? rowsRes.results.slice(0, limit) : rowsRes.results;
  const items = await hydrateProducts(
    c.env.DB,
    tenant.tenantId,
    sliced,
    tenant.config.storefront.allowDiscountDisplay
  );

  const response: PaginatedProductsDTO = {
    items,
    nextCursor: hasMore ? sliced[sliced.length - 1].id : null,
    totalCount: countRow?.cnt ?? items.length,
  };

  return c.json(response);
});

catalogRoutes.get('/products/:productId', async (c) => {
  const tenant = c.get('tenant');
  const productId = c.req.param('productId');

  const row = await c.env.DB.prepare(
    `SELECT id, sku, slug, name, description, category, brand, status, attributes_json
     FROM products
     WHERE tenant_id = ? AND (id = ? OR slug = ?) AND status = 'active'
     LIMIT 1`
  )
    .bind(tenant.tenantId, productId, productId)
    .first<ProductRow>();

  if (!row) {
    throw new CommerceApiError(
      ERROR_CODES.NOT_FOUND,
      'Product not found.',
      404,
      undefined,
      c.get('correlationId')
    );
  }

  const [product] = await hydrateProducts(
    c.env.DB,
    tenant.tenantId,
    [row],
    tenant.config.storefront.allowDiscountDisplay
  );
  return c.json(product);
});

const MediaItemSchema = z.object({
  url: z.string().min(1),
  altText: z.string().default(''),
  mediaType: z.enum(['image', 'video']).default('image'),
});

function validateMediaLimits(media: Array<z.infer<typeof MediaItemSchema>>) {
  const imageCount = media.filter((m) => m.mediaType === 'image').length;
  const videoCount = media.filter((m) => m.mediaType === 'video').length;
  if (imageCount > 5) {
    throw new CommerceApiError(
      ERROR_CODES.VALIDATION_FAILED,
      'A single product can have a maximum of 5 images.',
      400
    );
  }
  if (videoCount > 1) {
    throw new CommerceApiError(
      ERROR_CODES.VALIDATION_FAILED,
      'A single product can have a maximum of 1 video.',
      400
    );
  }
}

const CreateProductSchema = z.object({
  sku: z.string().min(2),
  slug: z.string().min(2),
  name: z.string().min(2),
  description: z.string().default(''),
  category: z.string().min(1),
  brand: z.string().default(''),
  attributes: z.record(z.unknown()).default({}),
  mediaUrl: z.string().min(1).optional(),
  media: z.array(MediaItemSchema).optional(),
  variant: z.object({
    sku: z.string().min(2),
    title: z.string().min(1),
    options: z.record(z.string()).default({}),
    priceMinor: z.number().int().min(0),
    listPriceMinor: z.number().int().min(0).nullable().optional(),
    initialStock: z.number().int().min(0).default(0),
  }),
});

catalogRoutes.post(
  '/admin/products',
  requireRoles('tenant_admin', 'catalog_operator', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const auth = c.get('auth')!;
    const body = CreateProductSchema.parse(await c.req.json());

    const productId = `prod_${crypto.randomUUID().slice(0, 12)}`;
    const variantId = `var_${crypto.randomUUID().slice(0, 12)}`;

    const priceList = await c.env.DB.prepare(
      `SELECT id FROM price_lists WHERE tenant_id = ? AND is_default = 1 LIMIT 1`
    )
      .bind(tenant.tenantId)
      .first<{ id: string }>();

    const location = await c.env.DB.prepare(
      `SELECT id FROM inventory_locations WHERE tenant_id = ? AND is_default = 1 LIMIT 1`
    )
      .bind(tenant.tenantId)
      .first<{ id: string }>();

    if (!priceList || !location) {
      throw new CommerceApiError(
        ERROR_CODES.INTERNAL_ERROR,
        'Tenant default price list or inventory location is not configured.',
        500
      );
    }

    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `INSERT INTO products (id, tenant_id, sku, slug, name, description, category, brand, status, attributes_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
      ).bind(
        productId,
        tenant.tenantId,
        body.sku,
        body.slug,
        body.name,
        body.description,
        body.category,
        body.brand,
        JSON.stringify(body.attributes)
      ),
      c.env.DB.prepare(
        `INSERT INTO product_variants (id, tenant_id, product_id, sku, title, options_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(
        variantId,
        tenant.tenantId,
        productId,
        body.variant.sku,
        body.variant.title,
        JSON.stringify(body.variant.options)
      ),
      c.env.DB.prepare(
        `INSERT INTO prices (id, tenant_id, price_list_id, variant_id, price_minor, list_price_minor, currency)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        `pr_${crypto.randomUUID().slice(0, 12)}`,
        tenant.tenantId,
        priceList.id,
        variantId,
        body.variant.priceMinor,
        body.variant.listPriceMinor ?? null,
        tenant.defaultCurrency
      ),
      c.env.DB.prepare(
        `INSERT INTO inventory_balances (id, tenant_id, location_id, variant_id, on_hand, reserved, safety_stock)
         VALUES (?, ?, ?, ?, ?, 0, 0)`
      ).bind(
        `inv_${crypto.randomUUID().slice(0, 12)}`,
        tenant.tenantId,
        location.id,
        variantId,
        body.variant.initialStock
      ),
      c.env.DB.prepare(
        `INSERT INTO audit_events (id, tenant_id, actor, action, target_type, target_id, summary_json, correlation_id)
         VALUES (?, ?, ?, 'product.created', 'product', ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        auth.actorId,
        productId,
        JSON.stringify({ sku: body.sku, name: body.name }),
        c.get('correlationId')
      ),
    ];

    const mediaList =
      body.media ??
      (body.mediaUrl ? [{ url: body.mediaUrl, altText: body.name, mediaType: 'image' as const }] : []);
    validateMediaLimits(mediaList);

    mediaList.forEach((m, idx) => {
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO product_media (id, tenant_id, product_id, url, alt_text, sort_order, media_type)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          `med_${crypto.randomUUID().slice(0, 12)}`,
          tenant.tenantId,
          productId,
          m.url,
          m.altText || body.name,
          idx,
          m.mediaType
        )
      );
    });

    await c.env.DB.batch(statements);
    return c.json({ productId, variantId, sku: body.sku }, 201);
  }
);

const UpdateProductSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  category: z.string().min(1).optional(),
  brand: z.string().optional(),
  status: z.enum(['active', 'draft', 'archived']).optional(),
  attributes: z.record(z.unknown()).optional(),
  media: z.array(MediaItemSchema).optional(),
});

catalogRoutes.patch(
  '/admin/products/:productId',
  requireRoles('tenant_admin', 'catalog_operator', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const auth = c.get('auth')!;
    const productId = c.req.param('productId');
    const body = UpdateProductSchema.parse(await c.req.json());

    const existing = await c.env.DB.prepare(
      `SELECT id, name, description, category, brand, status, attributes_json
       FROM products WHERE tenant_id = ? AND id = ? LIMIT 1`
    )
      .bind(tenant.tenantId, productId)
      .first<ProductRow>();

    if (!existing) {
      throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Product not found.', 404);
    }

    if (body.media) {
      validateMediaLimits(body.media);
    }

    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `UPDATE products
         SET name = ?, description = ?, category = ?, brand = ?, status = ?, attributes_json = ?, updated_at = datetime('now')
         WHERE tenant_id = ? AND id = ?`
      ).bind(
        body.name ?? existing.name,
        body.description ?? existing.description,
        body.category ?? existing.category,
        body.brand ?? existing.brand,
        body.status ?? existing.status,
        body.attributes ? JSON.stringify(body.attributes) : existing.attributes_json,
        tenant.tenantId,
        productId
      ),
      c.env.DB.prepare(
        `INSERT INTO audit_events (id, tenant_id, actor, action, target_type, target_id, summary_json, correlation_id)
         VALUES (?, ?, ?, 'product.updated', 'product', ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        tenant.tenantId,
        auth.actorId,
        productId,
        JSON.stringify({ updatedFields: Object.keys(body) }),
        c.get('correlationId')
      ),
    ];

    if (body.media) {
      statements.push(
        c.env.DB.prepare(`DELETE FROM product_media WHERE tenant_id = ? AND product_id = ?`).bind(
          tenant.tenantId,
          productId
        )
      );
      body.media.forEach((m, idx) => {
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO product_media (id, tenant_id, product_id, url, alt_text, sort_order, media_type)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            `med_${crypto.randomUUID().slice(0, 12)}`,
            tenant.tenantId,
            productId,
            m.url,
            m.altText || body.name || existing.name,
            idx,
            m.mediaType
          )
        );
      });
    }

    await c.env.DB.batch(statements);
    return c.json({ productId, updated: true });
  }
);

const UpdateVariantSchema = z.object({
  title: z.string().min(1).optional(),
  options: z.record(z.string()).optional(),
  priceMinor: z.number().int().min(0).optional(),
  listPriceMinor: z.number().int().min(0).nullable().optional(),
});

catalogRoutes.patch(
  '/admin/variants/:variantId',
  requireRoles('tenant_admin', 'catalog_operator', 'platform_operator'),
  async (c) => {
    const tenant = c.get('tenant');
    const variantId = c.req.param('variantId');
    const body = UpdateVariantSchema.parse(await c.req.json());

    const existing = await c.env.DB.prepare(
      `SELECT id, title, options_json FROM product_variants WHERE tenant_id = ? AND id = ? LIMIT 1`
    )
      .bind(tenant.tenantId, variantId)
      .first<{ id: string; title: string; options_json: string }>();

    if (!existing) {
      throw new CommerceApiError(ERROR_CODES.NOT_FOUND, 'Variant not found.', 404);
    }

    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `UPDATE product_variants SET title = ?, options_json = ? WHERE tenant_id = ? AND id = ?`
      ).bind(
        body.title ?? existing.title,
        body.options ? JSON.stringify(body.options) : existing.options_json,
        tenant.tenantId,
        variantId
      ),
    ];

    if (body.priceMinor !== undefined || body.listPriceMinor !== undefined) {
      const priceRow = await c.env.DB.prepare(
        `SELECT pr.id, pr.price_minor, pr.list_price_minor
         FROM prices pr
         JOIN price_lists pl ON pl.id = pr.price_list_id AND pl.is_default = 1
         WHERE pr.tenant_id = ? AND pr.variant_id = ? LIMIT 1`
      )
        .bind(tenant.tenantId, variantId)
        .first<{ id: string; price_minor: number; list_price_minor: number | null }>();

      if (priceRow) {
        statements.push(
          c.env.DB.prepare(
            `UPDATE prices SET price_minor = ?, list_price_minor = ? WHERE tenant_id = ? AND id = ?`
          ).bind(
            body.priceMinor ?? priceRow.price_minor,
            body.listPriceMinor === undefined ? priceRow.list_price_minor : body.listPriceMinor,
            tenant.tenantId,
            priceRow.id
          )
        );
      }
    }

    await c.env.DB.batch(statements);
    return c.json({ variantId, updated: true });
  }
);
