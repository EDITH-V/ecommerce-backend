import { Hono } from 'hono';
import type { StorefrontPublicDTO } from '@ecommerce/shared';
import type { AppVariables, Env } from '../env.js';

export const storefrontRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

storefrontRoutes.get('/storefront', async (c) => {
  const tenant = c.get('tenant');

  const categoriesRes = await c.env.DB.prepare(
    `SELECT DISTINCT category FROM products
     WHERE tenant_id = ? AND status = 'active'
     ORDER BY category ASC`
  )
    .bind(tenant.tenantId)
    .all<{ category: string }>();

  const payload: StorefrontPublicDTO = {
    tenantId: tenant.tenantId,
    slug: tenant.slug,
    name: tenant.name,
    defaultLocale: tenant.defaultLocale,
    defaultCurrency: tenant.defaultCurrency,
    locales: tenant.config.tenant.locales,
    currencies: tenant.config.tenant.currencies,
    configRevision: tenant.configRevision,
    storefront: tenant.config.storefront,
    commerce: {
      guestCheckout: tenant.config.commerce.guestCheckout,
      fulfillmentModes: tenant.config.commerce.fulfillmentModes,
      freeShippingThresholdMinor: tenant.config.commerce.freeShippingThresholdMinor,
    },
    categories: categoriesRes.results.map((r) => r.category),
  };

  c.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  return c.json(payload);
});
