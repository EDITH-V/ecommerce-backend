import type { Context, Next } from 'hono';
import { CommerceApiError, ERROR_CODES, TenantConfigSchema } from '@ecommerce/shared';
import type { AppVariables, Env, TenantContext } from '../env.js';

interface TenantRow {
  id: string;
  slug: string;
  name: string;
  status: string;
  default_locale: string;
  default_currency: string;
  revision: number;
  config_json: string;
}

export async function correlationMiddleware(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next
): Promise<Response | void> {
  const correlationId = c.req.header('X-Correlation-Id') || crypto.randomUUID();
  c.set('correlationId', correlationId);
  await next();
  c.header('X-Correlation-Id', correlationId);
}

export async function resolveTenantMiddleware(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next
): Promise<Response | void> {
  const storefrontKey = c.req.header('X-Storefront-Key')?.trim();
  const rawHost = c.req.header('X-Forwarded-Host') || c.req.header('Host') || '';
  const hostname = rawHost.split(':')[0].toLowerCase();

  let row: TenantRow | null = null;

  if (storefrontKey) {
    row = await c.env.DB.prepare(
      `SELECT t.id, t.slug, t.name, t.status, t.default_locale, t.default_currency,
              r.revision, r.config_json
       FROM tenants t
       JOIN tenant_config_revisions r ON r.tenant_id = t.id AND r.is_active = 1
       WHERE t.storefront_key = ? AND t.status IN ('active', 'preview')
       LIMIT 1`
    )
      .bind(storefrontKey)
      .first<TenantRow>();
  } else if (hostname) {
    row = await c.env.DB.prepare(
      `SELECT t.id, t.slug, t.name, t.status, t.default_locale, t.default_currency,
              r.revision, r.config_json
       FROM tenant_domains d
       JOIN tenants t ON t.id = d.tenant_id
       JOIN tenant_config_revisions r ON r.tenant_id = t.id AND r.is_active = 1
       WHERE d.hostname = ? AND d.verified = 1 AND t.status IN ('active', 'preview')
       LIMIT 1`
    )
      .bind(hostname)
      .first<TenantRow>();
  }

  if (!row) {
    throw new CommerceApiError(
      ERROR_CODES.FORBIDDEN,
      'Unable to resolve verified tenant context from storefront key or host.',
      403,
      undefined,
      c.get('correlationId')
    );
  }

  const parsedConfig = TenantConfigSchema.parse(JSON.parse(row.config_json));
  const tenantCtx: TenantContext = {
    tenantId: row.id,
    slug: row.slug,
    name: row.name,
    defaultLocale: row.default_locale,
    defaultCurrency: row.default_currency,
    configRevision: row.revision,
    config: parsedConfig,
  };

  c.set('tenant', tenantCtx);

  // Per-tenant CORS headers
  const origin = c.req.header('Origin');
  const allowedOrigins = parsedConfig.integrations.corsOrigins;
  if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
    c.header('Access-Control-Allow-Origin', allowedOrigins.includes('*') ? '*' : origin);
    c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    c.header(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Storefront-Key, Idempotency-Key, If-Match, X-Correlation-Id'
    );
    c.header('Access-Control-Expose-Headers', 'ETag, X-Correlation-Id');
  }

  await next();
}
