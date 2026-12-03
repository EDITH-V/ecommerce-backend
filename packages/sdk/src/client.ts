import {
  CommerceApiError,
  type ApiErrorPayload,
  type CartDTO,
  type CheckoutDTO,
  type CheckoutInput,
  type OrderDTO,
  type PaginatedProductsDTO,
  type PaymentAttemptDTO,
  type PriceQuoteDTO,
  type ProductDTO,
  type QuoteLineInput,
  type StorefrontPublicDTO,
} from '@ecommerce/shared';

export interface CommerceClientOptions {
  baseUrl: string;
  storefrontKey: string;
  getAuthToken?: () => string | null;
}

export class CommerceClient {
  private readonly baseUrl: string;
  private readonly storefrontKey: string;
  private readonly getAuthToken?: () => string | null;

  constructor(options: CommerceClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.storefrontKey = options.storefrontKey;
    this.getAuthToken = options.getAuthToken;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('X-Storefront-Key', this.storefrontKey);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const token = this.getAuthToken?.();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${this.baseUrl}/v1${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      let errPayload: ApiErrorPayload | null = null;
      try {
        errPayload = (await res.json()) as ApiErrorPayload;
      } catch {
        // ignore non-JSON errors
      }
      if (errPayload?.error) {
        throw new CommerceApiError(
          errPayload.error.code,
          errPayload.error.message,
          res.status,
          errPayload.error.details,
          errPayload.error.correlationId
        );
      }
      throw new CommerceApiError('INTERNAL_ERROR', `HTTP ${res.status} error`, res.status);
    }

    return (await res.json()) as T;
  }

  getStorefront(): Promise<StorefrontPublicDTO> {
    return this.request<StorefrontPublicDTO>('/storefront');
  }

  listProducts(params?: {
    category?: string;
    q?: string;
    cursor?: string;
    limit?: number;
  }): Promise<PaginatedProductsDTO> {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.q) qs.set('q', params.q);
    if (params?.cursor) qs.set('cursor', params.cursor);
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return this.request<PaginatedProductsDTO>(`/products${query ? `?${query}` : ''}`);
  }

  getProduct(productIdOrSlug: string): Promise<ProductDTO> {
    return this.request<ProductDTO>(`/products/${encodeURIComponent(productIdOrSlug)}`);
  }

  calculateQuote(
    items: QuoteLineInput[],
    fulfillmentMode: 'delivery' | 'pickup' = 'delivery',
    promoCode?: string
  ): Promise<PriceQuoteDTO> {
    return this.request<PriceQuoteDTO>('/price-quotes', {
      method: 'POST',
      body: JSON.stringify({ items, fulfillmentMode, promoCode }),
    });
  }

  createCart(): Promise<CartDTO> {
    return this.request<CartDTO>('/carts', { method: 'POST' });
  }

  getCart(cartId: string, promoCode?: string): Promise<CartDTO> {
    const qs = promoCode ? `?promoCode=${encodeURIComponent(promoCode)}` : '';
    return this.request<CartDTO>(`/carts/${encodeURIComponent(cartId)}${qs}`);
  }

  setCartItem(
    cartId: string,
    variantId: string,
    quantity: number,
    expectedVersion?: number
  ): Promise<CartDTO> {
    const headers: Record<string, string> = {};
    if (expectedVersion != null) {
      headers['If-Match'] = `"v${expectedVersion}"`;
    }
    return this.request<CartDTO>(
      `/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(variantId)}`,
      {
        method: 'PUT',
        headers,
        body: JSON.stringify({ quantity }),
      }
    );
  }

  createCheckout(input: CheckoutInput, idempotencyKey = crypto.randomUUID()): Promise<CheckoutDTO> {
    return this.request<CheckoutDTO>('/checkouts', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    });
  }

  initiatePayment(
    checkoutId: string,
    idempotencyKey = crypto.randomUUID()
  ): Promise<PaymentAttemptDTO> {
    return this.request<PaymentAttemptDTO>(
      `/checkouts/${encodeURIComponent(checkoutId)}/payment`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({}),
      }
    );
  }

  getOrder(orderIdOrNumber: string): Promise<OrderDTO> {
    return this.request<OrderDTO>(`/orders/${encodeURIComponent(orderIdOrNumber)}`);
  }

  /**
   * Sandbox-only helper to simulate a signed payment gateway webhook in local dev.
   */
  async simulateSandboxPayment(
    provider: string,
    providerReference: string,
    outcome: 'payment.captured' | 'payment.failed' = 'payment.captured'
  ): Promise<void> {
    const signed = await this.request<{
      signature: string;
      payload: Record<string, unknown>;
    }>('/sandbox/simulate-payment', {
      method: 'POST',
      body: JSON.stringify({ provider, providerReference, outcome }),
    });

    const res = await fetch(`${this.baseUrl}/v1/webhooks/${encodeURIComponent(provider)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signed.signature,
      },
      body: JSON.stringify(signed.payload),
    });

    if (!res.ok) {
      throw new CommerceApiError('INTERNAL_ERROR', 'Sandbox webhook delivery failed', res.status);
    }
  }

  getSandboxAdminToken(role: 'tenant_admin' | 'platform_operator' = 'tenant_admin'): Promise<{
    token: string;
    tenantId: string;
    role: string;
    expiresIn: number;
  }> {
    return this.request('/auth/sandbox-token', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
  }

  getAdminTenantConfig(token: string): Promise<{
    tenantId: string;
    revision: number;
    config: Record<string, unknown>;
  }> {
    return this.request('/admin/tenants/config', {
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  updateAdminTenantConfig(
    token: string,
    config: Record<string, unknown>
  ): Promise<{ tenantId: string; revision: number; config: Record<string, unknown> }> {
    return this.request('/admin/tenants/config', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(config),
    });
  }

  createAdminProduct(
    token: string,
    payload: {
      sku: string;
      slug: string;
      name: string;
      description: string;
      category: string;
      brand: string;
      attributes?: Record<string, unknown>;
      media?: Array<{ url: string; altText?: string; mediaType: 'image' | 'video' }>;
      variant: {
        sku: string;
        title: string;
        options?: Record<string, string>;
        priceMinor: number;
        listPriceMinor?: number | null;
        initialStock: number;
      };
    }
  ): Promise<{ productId: string; variantId: string; sku: string }> {
    return this.request('/admin/products', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  }

  updateAdminProduct(
    token: string,
    productId: string,
    payload: {
      name?: string;
      description?: string;
      category?: string;
      brand?: string;
      status?: 'active' | 'draft' | 'archived';
      attributes?: Record<string, unknown>;
      media?: Array<{ url: string; altText?: string; mediaType: 'image' | 'video' }>;
    }
  ): Promise<{ productId: string; updated: boolean }> {
    return this.request(`/admin/products/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  }

  updateAdminVariant(
    token: string,
    variantId: string,
    payload: {
      title?: string;
      options?: Record<string, string>;
      priceMinor?: number;
      listPriceMinor?: number | null;
    }
  ): Promise<{ variantId: string; updated: boolean }> {
    return this.request(`/admin/variants/${encodeURIComponent(variantId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  }

  adjustInventory(
    token: string,
    payload: { variantId: string; delta: number; reason: string }
  ): Promise<{ variantId: string; previousOnHand: number; newOnHand: number }> {
    return this.request('/admin/inventory-adjustments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  }
}
