import type { TenantConfig } from '@ecommerce/shared';
import { roundHalfUp } from '@ecommerce/shared';

export interface TaxAndShippingResult {
  taxTotalMinor: number;
  shippingTotalMinor: number;
}

/**
 * Calculates tax and shipping from tenant's configured commercial policy.
 * Uses integer minor units and deterministic half-up rounding.
 */
export function calculateTaxAndShipping(
  taxableSubtotalMinor: number,
  fulfillmentMode: 'delivery' | 'pickup',
  config: TenantConfig
): TaxAndShippingResult {
  const effectiveTaxable = Math.max(0, taxableSubtotalMinor);
  const taxTotalMinor = roundHalfUp((effectiveTaxable * config.commerce.taxRateBps) / 10_000);

  let shippingTotalMinor = 0;
  if (fulfillmentMode === 'delivery') {
    const threshold = config.commerce.freeShippingThresholdMinor;
    if (effectiveTaxable > 0 && effectiveTaxable < threshold) {
      shippingTotalMinor = config.commerce.flatShippingMinor;
    }
  }

  return {
    taxTotalMinor,
    shippingTotalMinor,
  };
}
