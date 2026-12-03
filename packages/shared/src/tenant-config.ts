import { z } from 'zod';

export const TenantConfigSchema = z.object({
  schemaVersion: z.literal('1.0'),
  tenant: z.object({
    slug: z.string().min(2).max(64),
    name: z.string().min(1).max(120),
    domains: z.array(z.string()).default([]),
    locales: z.array(z.string()).min(1).default(['en-IN']),
    defaultLocale: z.string().default('en-IN'),
    currencies: z.array(z.string().length(3)).min(1).default(['INR']),
    defaultCurrency: z.string().length(3).default('INR'),
  }),
  storefront: z.object({
    theme: z.string().default('default@1.0.0'),
    brandColor: z.string().default('#111827'),
    accentColor: z.string().default('#2563EB'),
    logoUrl: z.string().optional(),
    tagline: z.string().optional(),
    allowDiscountDisplay: z.boolean().default(true),
  }),
  commerce: z.object({
    guestCheckout: z.boolean().default(true),
    cartReservation: z.boolean().default(false),
    reservationTtlSeconds: z.number().int().min(60).max(3600).default(900),
    pricePolicy: z.enum(['standard-v1']).default('standard-v1'),
    promotionPolicy: z.enum(['standard-v1', 'stackable-v1']).default('standard-v1'),
    inventoryPolicy: z.enum(['location-available-to-promise-v1']).default('location-available-to-promise-v1'),
    fulfillmentModes: z.array(z.enum(['delivery', 'pickup'])).min(1).default(['delivery']),
    taxRateBps: z.number().int().min(0).max(5000).default(1800), // 18% GST default
    flatShippingMinor: z.number().int().min(0).default(0),
    freeShippingThresholdMinor: z.number().int().min(0).default(99900), // ₹999
  }),
  integrations: z.object({
    paymentProvider: z.enum(['sandbox-razorpay', 'sandbox-stripe']).default('sandbox-razorpay'),
    taxProvider: z.enum(['configured-policy', 'external-mock']).default('configured-policy'),
    inventorySource: z.enum(['platform-ledger']).default('platform-ledger'),
    corsOrigins: z.array(z.string()).default(['*']),
  }),
});

export type TenantConfig = z.infer<typeof TenantConfigSchema>;
