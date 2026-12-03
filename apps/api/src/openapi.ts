export const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'E-commerce Backend API',
    version: '1.0.0',
    description:
      'Generic, tenant-isolated E-commerce Backend API running on Cloudflare Workers, D1, Durable Objects, and R2. Designed for any pluggable client storefront.',
  },
  servers: [{ url: '/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      StorefrontKey: {
        type: 'apiKey',
        in: 'header',
        name: 'X-Storefront-Key',
      },
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ StorefrontKey: [] }],
  paths: {
    '/storefront': {
      get: {
        summary: 'Get public tenant storefront config, theme tokens, and categories',
        responses: { '200': { description: 'StorefrontPublicDTO' } },
      },
    },
    '/products': {
      get: {
        summary: 'List/search tenant-scoped active products with variants, MRP, discounts, and stock',
        parameters: [
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'PaginatedProductsDTO' } },
      },
    },
    '/products/{productId}': {
      get: {
        summary: 'Get single product by ID or slug',
        responses: { '200': { description: 'ProductDTO' }, '404': { description: 'NOT_FOUND' } },
      },
    },
    '/price-quotes': {
      post: {
        summary: 'Calculate authoritative server price quote with promotions, tax, and shipping',
        responses: { '200': { description: 'PriceQuoteDTO' } },
      },
    },
    '/carts': {
      post: {
        summary: 'Create a persistent tenant-scoped cart',
        responses: { '201': { description: 'CartDTO' } },
      },
    },
    '/carts/{cartId}': {
      get: {
        summary: 'Retrieve cart with live price quote',
        responses: { '200': { description: 'CartDTO' } },
      },
    },
    '/carts/{cartId}/items/{variantId}': {
      put: {
        summary: 'Set item quantity (supports If-Match ETag optimistic concurrency)',
        responses: {
          '200': { description: 'CartDTO' },
          '409': { description: 'CONFLICT or INSUFFICIENT_STOCK' },
        },
      },
    },
    '/checkouts': {
      post: {
        summary: 'Idempotently validate cart, reserve stock atomically, and create pending_payment order',
        parameters: [
          { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '201': { description: 'CheckoutDTO' },
          '409': { description: 'PRICE_CHANGED, INSUFFICIENT_STOCK, or IDEMPOTENCY_CONFLICT' },
        },
      },
    },
    '/checkouts/{checkoutId}/payment': {
      post: {
        summary: 'Idempotently initiate payment attempt with configured provider adapter',
        parameters: [
          { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } },
        ],
        responses: { '201': { description: 'PaymentAttemptDTO' } },
      },
    },
    '/webhooks/{provider}': {
      post: {
        summary: 'Verify HMAC-SHA256 provider signature, deduplicate, and finalize order/inventory',
        responses: { '200': { description: 'Webhook acknowledged' } },
      },
    },
    '/orders/{orderId}': {
      get: {
        summary: 'Retrieve order snapshot and current status',
        responses: { '200': { description: 'OrderDTO' } },
      },
    },
  },
};
