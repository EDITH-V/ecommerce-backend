import type { Role, TenantConfig } from '@ecommerce/shared';

export interface Env {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  INVENTORY_DO: DurableObjectNamespace;
  ENVIRONMENT: string;
  ENCRYPTION_KEY_BASE64: string;
  JWT_SECRET: string;
  WEBHOOK_SECRET: string;
}

export interface TenantContext {
  tenantId: string;
  slug: string;
  name: string;
  defaultLocale: string;
  defaultCurrency: string;
  configRevision: number;
  config: TenantConfig;
}

export interface AuthContext {
  actorId: string;
  tenantId: string;
  role: Role;
  email?: string;
}

export type AppVariables = {
  correlationId: string;
  tenant: TenantContext;
  auth?: AuthContext;
};
