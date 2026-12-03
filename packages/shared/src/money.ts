/**
 * Money & pricing utilities using integer minor units (e.g., paise for INR, cents for USD).
 * Avoids floating-point drift in commerce calculations.
 */

export const CURRENCY_DECIMALS: Record<string, number> = {
  INR: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  JPY: 0,
};

export function getCurrencyDecimals(currency: string): number {
  return CURRENCY_DECIMALS[currency.toUpperCase()] ?? 2;
}

export function formatMoney(minorUnits: number, currency = 'INR', locale = 'en-IN'): string {
  const decimals = getCurrencyDecimals(currency);
  const major = minorUnits / Math.pow(10, decimals);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(major);
}

/**
 * Computes discount amount and rounded percentage only when listPrice > effectivePrice > 0.
 * Never invents a discount when listPrice is absent or not greater than effectivePrice.
 */
export function computeDiscountPresentation(
  effectiveUnitPrice: number,
  listPrice: number | null | undefined,
  allowDiscountDisplay: boolean
): {
  listPrice: number | null;
  discountAmount: number;
  discountPercent: number;
} {
  if (!allowDiscountDisplay || listPrice == null || listPrice <= effectiveUnitPrice || listPrice <= 0) {
    return {
      listPrice: allowDiscountDisplay && listPrice != null ? listPrice : null,
      discountAmount: 0,
      discountPercent: 0,
    };
  }

  const discountAmount = listPrice - effectiveUnitPrice;
  const discountPercent = Math.round((discountAmount / listPrice) * 100);
  return {
    listPrice,
    discountAmount,
    discountPercent,
  };
}

export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}
