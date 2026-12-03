import type { TenantConfig } from './tenant-config.js';

export type OrderState =
  | 'pending_payment'
  | 'confirmed'
  | 'accepted'
  | 'fulfilling'
  | 'shipped'
  | 'ready_for_pickup'
  | 'completed'
  | 'payment_failed'
  | 'cancelled'
  | 'refund_pending'
  | 'refunded'
  | 'needs_review';

export type Role =
  | 'shopper'
  | 'tenant_admin'
  | 'catalog_operator'
  | 'inventory_operator'
  | 'support'
  | 'platform_operator';

export interface StorefrontPublicDTO {
  tenantId: string;
  slug: string;
  name: string;
  defaultLocale: string;
  defaultCurrency: string;
  locales: string[];
  currencies: string[];
  configRevision: number;
  storefront: TenantConfig['storefront'];
  commerce: {
    guestCheckout: boolean;
    fulfillmentModes: Array<'delivery' | 'pickup'>;
    freeShippingThresholdMinor: number;
  };
  categories: string[];
}

export interface ProductMediaDTO {
  id: string;
  url: string;
  altText: string;
  sortOrder: number;
  mediaType: 'image' | 'video';
}

export interface ProductVariantDTO {
  id: string;
  sku: string;
  title: string;
  options: Record<string, string>;
  unit: string;
  priceMinor: number;
  listPriceMinor: number | null;
  discountAmountMinor: number;
  discountPercent: number;
  currency: string;
  availableToPromise: number;
  inStock: boolean;
}

export interface ProductDTO {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  brand: string;
  status: 'active' | 'draft' | 'archived';
  attributes: Record<string, unknown>;
  media: ProductMediaDTO[];
  variants: ProductVariantDTO[];
}

export interface PaginatedProductsDTO {
  items: ProductDTO[];
  nextCursor: string | null;
  totalCount: number;
}

export interface QuoteLineInput {
  variantId: string;
  quantity: number;
}

export interface QuoteLineDTO {
  variantId: string;
  sku: string;
  productName: string;
  variantTitle: string;
  quantity: number;
  unitPriceMinor: number;
  listPriceMinor: number | null;
  discountAmountMinor: number;
  discountPercent: number;
  lineSubtotalMinor: number;
  lineDiscountMinor: number;
  lineTotalMinor: number;
  availableToPromise: number;
  inStock: boolean;
}

export interface PriceQuoteDTO {
  quoteId: string;
  tenantId: string;
  currency: string;
  policyRevision: number;
  promoCode: string | null;
  lines: QuoteLineDTO[];
  lineSubtotalMinor: number;
  discountTotalMinor: number;
  taxTotalMinor: number;
  shippingTotalMinor: number;
  grandTotalMinor: number;
  expiresAt: string;
}

export interface CartItemDTO {
  variantId: string;
  sku: string;
  productId: string;
  productName: string;
  variantTitle: string;
  imageUrl: string | null;
  quantity: number;
  unitPriceMinor: number;
  listPriceMinor: number | null;
  discountPercent: number;
  lineSubtotalMinor: number;
  availableToPromise: number;
}

export interface CartDTO {
  id: string;
  tenantId: string;
  customerId: string | null;
  currency: string;
  version: number;
  items: CartItemDTO[];
  quote: PriceQuoteDTO | null;
  updatedAt: string;
}

export interface AddressInput {
  fullName: string;
  phone: string;
  email: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface CheckoutInput {
  cartId: string;
  fulfillmentMode: 'delivery' | 'pickup';
  address: AddressInput;
  promoCode?: string;
  expectedGrandTotalMinor?: number;
}

export interface CheckoutDTO {
  checkoutId: string;
  orderId: string;
  orderNumber: string;
  state: string;
  orderState: OrderState;
  currency: string;
  grandTotalMinor: number;
  reservationExpiresAt: string;
  quote: PriceQuoteDTO;
}

export interface PaymentAttemptDTO {
  paymentAttemptId: string;
  checkoutId: string;
  orderId: string;
  provider: string;
  providerReference: string;
  amountMinor: number;
  currency: string;
  state: 'initiated' | 'authorized' | 'captured' | 'failed';
  clientPayload: Record<string, unknown>;
}

export interface OrderLineDTO {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  variantTitle: string;
  quantity: number;
  unitPriceMinor: number;
  listPriceMinor: number | null;
  discountTotalMinor: number;
  lineTotalMinor: number;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  tenantId: string;
  state: OrderState;
  fulfillmentMode: 'delivery' | 'pickup';
  currency: string;
  lineSubtotalMinor: number;
  discountTotalMinor: number;
  taxTotalMinor: number;
  shippingTotalMinor: number;
  grandTotalMinor: number;
  policyRevision: number;
  address: AddressInput;
  lines: OrderLineDTO[];
  paymentState: string | null;
  createdAt: string;
  updatedAt: string;
}
