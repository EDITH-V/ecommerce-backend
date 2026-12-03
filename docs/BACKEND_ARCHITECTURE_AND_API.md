# E-commerce Backend — Generic Multi-Tenant Architecture & API Guide

This document is a **complete, standalone reference** for the generic **E-commerce Backend** (`ecommerce-backend`). Any frontend team can build a brand-new storefront UI (for example, **Metro Objects Apple Accessories**, a **Toys ordering website**, fashion store, or electronics store) and integrate every commerce workflow using this document alone—without modifying backend code.

---

## 1. Cloudflare Architecture & Scalability Model

The backend is deployed as a **Cloudflare Worker** (`apps/api`) using **Hono** and native Cloudflare primitives:

| Layer | Cloudflare Service | Responsibility & Scalability Guarantee |
|---|---|---|
| **Edge Compute** | **Cloudflare Workers** | Runs across global PoPs in isolated V8 sandboxes. Sub-millisecond Hono routing keeps CPU usage well under the 10ms Free tier limit. |
| **Thread-Safe Concurrency** | **Durable Objects (`InventoryCoordinatorDO`)** | Single-threaded, strongly-consistent actor per `tenant_id`. Serializes simultaneous checkout stock locks so concurrent buyers cannot oversell the final unit. |
| **Relational System of Record** | **Cloudflare D1 (SQLite)** | Stores tenants, catalog, prices, carts, reservations, orders, payments, outbox, and audit logs. All tenant tables enforce `tenant_id` scoping and conditional stock updates. |
| **Media Storage** | **Cloudflare R2** | Object storage for product images/assets (`MEDIA_BUCKET`) with zero egress fees. |
| **Background Jobs** | **Cloudflare Cron Triggers** | Runs every minute (`*/1 * * * *`) to release expired `inventory_reservations` and publish `outbox_events`. |
| **Frontend Hosting** | **Cloudflare Pages** | Hosts any number of independent pluggable UIs (`storefront-apple-accessories`, future `storefront-toys`, etc.). |

---

## 2. Security, Encryption & Tenant Isolation

- **Tenant Resolution**: Every `/v1/*` request (except `/v1/webhooks/:provider` and `/v1/openapi.json`) resolves its tenant from **`X-Storefront-Key`** or verified **`Host`** header. Caller-supplied `tenant_id` in JSON bodies is **never** trusted.
- **AES-256-GCM Encryption at Rest**: Customer shipping/contact PII (`orders.encrypted_address`) is encrypted using Web Crypto (`crypto.subtle`) AES-256-GCM before being written to D1.
- **HMAC-SHA256 Signed Webhooks & JWTs**:
  - Payment webhooks (`POST /v1/webhooks/:provider`) require `X-Webhook-Signature` verified with constant-time comparison.
  - Admin/operator endpoints require `Authorization: Bearer <JWT>` where `claims.tid === resolvedTenantId`.
- **Idempotency**: Financial/inventory writes (`POST /v1/checkouts`, `POST /v1/checkouts/:id/payment`) require an `Idempotency-Key` header. Reusing a key with the same payload returns the cached response; reusing it with a different payload returns `409 IDEMPOTENCY_CONFLICT`.

---

## 3. Pluggable Storefront Onboarding (e.g., Toys UI)

To connect a new UI (such as the **Toys ordering website**):

1. **Use the seeded tenant key** (`sf_live_playful_toys_02` for Playful Toys, or `sf_live_apple_accessories_01` for Apple Accessories), or register a new tenant + `tenant_config_revisions`.
2. **Option A — Use `@ecommerce/sdk`**:
   ```ts
   import { CommerceClient } from '@ecommerce/sdk';

   const sdk = new CommerceClient({
     baseUrl: 'https://your-worker.workers.dev',
     storefrontKey: 'sf_live_playful_toys_02',
   });
   ```
3. **Option B — Call HTTP `/v1/*` directly** with `X-Storefront-Key: <your-key>`.

---

## 4. Complete API Endpoint Reference (`/v1`)

All endpoints return JSON. Every response includes `X-Correlation-Id`.

### 4.1 Storefront Bootstrap
- **`GET /v1/storefront`**
  - **Purpose**: Fetch tenant branding, currency (`INR`), locales, fulfillment modes, free-shipping threshold, and active product categories.
  - **Response `200`**:
    ```json
    {
      "tenantId": "t_apple_acc",
      "slug": "apple-accessories",
      "name": "iGear Studio — Apple Accessories",
      "defaultCurrency": "INR",
      "storefront": { "brandColor": "#1D1D1F", "accentColor": "#0071E3", "allowDiscountDisplay": true },
      "commerce": { "guestCheckout": true, "fulfillmentModes": ["delivery", "pickup"], "freeShippingThresholdMinor": 199900 },
      "categories": ["Audio & AirPods", "Cables & Adapters", "MagSafe Cases", "Power & Chargers"]
    }
    ```

### 4.2 Product Catalog
- **`GET /v1/products?category=&q=&cursor=&limit=20`**
  - **Purpose**: List/search active products with variants, minor-unit prices, MRP (`listPriceMinor`), discount %, and live `availableToPromise`.
  - **Mapping to UI**: Render product cards; bind variant selector pills to `product.variants[]`; display `priceMinor / 100` and crossed-out `listPriceMinor / 100` when `discountPercent > 0`.
- **`GET /v1/products/:productId`**
  - **Purpose**: Fetch a single product by `id` or `slug`.

### 4.3 Authoritative Price Quotes
- **`POST /v1/price-quotes`**
  - **Body**:
    ```json
    {
      "items": [{ "variantId": "var_case_blk_16p", "quantity": 1 }],
      "fulfillmentMode": "delivery",
      "promoCode": "APPLE10"
    }
    ```
  - **Response `200`**: Returns `quoteId`, `lineSubtotalMinor`, `discountTotalMinor`, `taxTotalMinor`, `shippingTotalMinor`, `grandTotalMinor`, and `expiresAt`.

### 4.4 Persistent Cart (with Optimistic ETag Concurrency)
- **`POST /v1/carts`** -> Creates a cart (`201`), returns `CartDTO` + `ETag: "v1"`.
- **`GET /v1/carts/:cartId?promoCode=`** -> Returns `CartDTO` with live `quote`.
- **`PUT /v1/carts/:cartId/items/:variantId`**
  - **Headers**: Optional `If-Match: "v1"` (prevents stale concurrent overwrites -> returns `409 CONFLICT`).
  - **Body**: `{ "quantity": 2 }` (`0` removes item).

### 4.5 Checkout, Payment & Webhooks
- **`POST /v1/checkouts`**
  - **Headers**: `Idempotency-Key: <uuid>` (required)
  - **Body**:
    ```json
    {
      "cartId": "cart_123",
      "fulfillmentMode": "delivery",
      "promoCode": "APPLE10",
      "expectedGrandTotalMinor": 456500,
      "address": {
        "fullName": "Aarav Sharma",
        "phone": "+91 9876543210",
        "email": "aarav@example.in",
        "line1": "42 Indiranagar 100ft Road",
        "city": "Bengaluru",
        "state": "Karnataka",
        "postalCode": "560038",
        "country": "IN"
      }
    }
    ```
  - **Behavior**: Reprices cart, returns `409 PRICE_CHANGED` if `expectedGrandTotalMinor` differs, acquires atomic stock lock via `InventoryCoordinatorDO` + D1, encrypts address with AES-256-GCM, and creates `pending_payment` order.
- **`POST /v1/checkouts/:checkoutId/payment`**
  - **Headers**: `Idempotency-Key: <uuid>` (required)
  - **Response `201`**: Returns `provider`, `providerReference`, and `clientPayload` for gateway handoff.
- **`POST /v1/webhooks/:provider`**
  - **Headers**: `X-Webhook-Signature: <hmac-sha256-hex>`
  - **Body**: `{ "eventId": "evt_1", "eventType": "payment.captured" | "payment.failed", "providerReference": "rzp_order_..." }`
  - **Behavior**: Constant-time signature verification, event deduplication, transitions order to `confirmed` (commits stock) or `payment_failed` (releases stock).
- **`GET /v1/orders/:orderId`**
  - **Purpose**: Retrieve order status, itemized lines, and decrypted shipping address.

### 4.6 Admin & Operator Endpoints (`Authorization: Bearer <JWT>`)
- **`POST /v1/admin/products`** (`tenant_admin`, `catalog_operator`) — Create product, variant, price, and initial stock.
- **`POST /v1/admin/inventory-adjustments`** (`tenant_admin`, `inventory_operator`) — Audited stock delta (`inventory_movements`).
- **`GET /v1/admin/orders`** & **`PATCH /v1/admin/orders/:orderId/state`** — Enforces explicit order state machine transitions.
- **`GET / PUT /v1/admin/tenants/config`** — Versioned Zod-validated tenant configuration revisions.
- **`GET /v1/admin/audit-events`** — Correlation-ID-linked audit trail.
- **`GET /v1/openapi.json`** — Live OpenAPI 3.1 contract.

---

## 5. Standard Error Codes

| Code | HTTP | Meaning & UI Action |
|---|---|---|
| `VALIDATION_FAILED` | `400` | Invalid input or promo code; display field message |
| `UNAUTHORIZED` / `FORBIDDEN` | `401` / `403` | Missing/invalid auth or tenant mismatch |
| `NOT_FOUND` | `404` | Resource does not exist in this tenant |
| `INSUFFICIENT_STOCK` | `409` | Not enough ATP stock; show available count |
| `PRICE_CHANGED` | `409` | Quote changed before checkout; prompt user to confirm new `details.quote` |
| `IDEMPOTENCY_CONFLICT` | `409` | Same `Idempotency-Key` reused with different payload |
| `CONFLICT` | `409` | Stale `If-Match` cart ETag or invalid state transition |
| `QUOTE_EXPIRED` | `410` | Reservation expired; restart checkout |
