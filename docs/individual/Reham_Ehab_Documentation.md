# Reham Ehab — Individual Documentation

CS425 Service-Oriented Computing — Team Project (CS425 E-commerce Platform)

| | |
|---|---|
| Student | Reham Ehab |
| Services | Order Service (port 4020, `order_db`) · Payment Service (port 4021, `payment_db`) |
| Real-time method | **Webhooks (HMAC-signed, with retries)** — Payment pushes signed payment events to Order |
| Pages | `/checkout`, `/checkout/pay/[paymentId]`, `/admin/webhooks` (CSR) · `/orders`, `/orders/[id]` (SSR) · `/payment-methods` (SSG) · `/best-sellers` (ISR) |

---

## 1. Overview

I implemented two NestJS microservices, each with its own MongoDB database.

**Order Service** (`services/order-service`) turns a cart into an order and owns the order's whole life:

- **Checkout** (`POST /orders`) is a small *saga*: read the cart (Cart C3) → get the shipping fee (Shipping C13) → generate the order id → reserve stock with that id (Inventory C5) → save the order as `PENDING_PAYMENT` → clear the cart (C4) → notify the customer (Notification C12). If saving fails, I **compensate** by releasing the reservation (C7).
- **State machine**: `PENDING_PAYMENT → PAID | PAYMENT_FAILED | CANCELLED`, `PAYMENT_FAILED → PAID | CANCELLED`, `PAID → SHIPPED → DELIVERED`. Any other move returns `409 Invalid order status transition`.
- **Order history** for customers (own orders) and admins (all orders), **best-seller statistics** (only PAID/SHIPPED/DELIVERED orders count) and **cancellation** of unpaid orders.
- **Webhook receiver** (`POST /webhooks/payments`): verifies the HMAC signature, ignores duplicates, and on `payment.succeeded` marks the order PAID, commits the stock, creates the shipment and notifies the customer; on `payment.failed` it marks PAYMENT_FAILED, releases the stock and notifies.
- It provides the internal contracts **C8** (order summary, used by Payment and Chat) and **C9** (status update from Shipping).
- It owns only order data: `orders` and `processed_webhook_events`.

**Payment Service** (`services/payment-service`) is a **mock payment provider in test mode** — no card data is ever entered:

- `POST /payments {orderId}` creates a payment intent. The amount is **always read from the order (C8)**, never from the client. The order must belong to the user (403) and be payable (409). It is idempotent: an existing PENDING payment for the order is returned.
- `POST /payments/:id/confirm {outcome}` simulates the provider: `success → SUCCEEDED`, `failure → FAILED ("Card declined (simulated)")`. Only PENDING payments can be confirmed (409 otherwise).
- After confirming, it **dispatches a webhook** to every active subscription, signed with HMAC-SHA256, with **retries and exponential back-off** and a **delivery log** for admins.
- It owns `payments`, `webhook_subscriptions` and `webhook_deliveries`.

## 2. Architecture diagram

```mermaid
flowchart TB
    FE["Next.js frontend (Vercel)<br/>my 7 pages + components/reham"]
    GW["API Gateway :4000<br/>/api/orders/* · /api/payments/*"]
    FE -->|HTTPS| GW

    subgraph MINE["My services (Reham)"]
        ORD["Order Service :4020"]
        PAY["Payment Service :4021"]
        ODB[("order_db<br/>orders<br/>processed_webhook_events")]
        PDB[("payment_db<br/>payments<br/>webhook_subscriptions<br/>webhook_deliveries")]
        ORD --- ODB
        PAY --- PDB
    end

    GW --> ORD
    GW --> PAY

    PAY -->|"C8 GET /internal/orders/:id (amount)"| ORD
    PAY ==>|"C10 WEBHOOK payment.* (HMAC-signed, retries)"| ORD

    CART["Cart Service — Zain"]
    INV["Inventory Service — Abdelrahman"]
    SHIP["Shipping Service — Retaj"]
    NOTIF["Notification Service — Zain"]
    CHAT["Support Chat — Retaj"]

    ORD -->|"C3 read cart · C4 clear cart"| CART
    ORD -->|"C5 reserve · C6 commit · C7 release"| INV
    ORD -->|"C13 shipping methods · C11 create shipment"| SHIP
    ORD -->|"C12 notify (fire-and-forget)"| NOTIF
    SHIP -->|"C9 PATCH /internal/orders/:id/status"| ORD
    CHAT -->|"C8 order summary"| ORD

    linkStyle 5 stroke:#c0392b,stroke-width:3px
```

The webhook (`C10`) is called **directly** by Payment, never through the gateway. All `/internal/*` calls go service-to-service with the `x-internal-api-key` header; the gateway blocks `/internal/*` from the internet.

## 3. API endpoints

Through the gateway: `/api` + path. Directly: `http://localhost:4020` (order), `http://localhost:4021` (payment). Every request below is also in each service's `requests.http`.

### 3.1 Order Service

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/orders` | JWT (+ optional `Idempotency-Key`) | Checkout: create an order from the cart |
| GET | `/orders?status=&page=&limit=` | JWT | Customer: my orders; admin: all orders |
| GET | `/orders/stats/top-products?limit=10` | Public | Best sellers (ISR page) |
| GET | `/orders/:id` | JWT, owner or admin | Order details + status history |
| PATCH | `/orders/:id/cancel` | JWT, owner or admin | Cancel an unpaid order (releases stock) |
| GET | `/internal/orders/:id` | Internal key | C8 order summary |
| PATCH | `/internal/orders/:id/status` | Internal key | C9 `SHIPPED` / `DELIVERED` |
| POST | `/webhooks/payments` | HMAC signature | C10 payment events |

**POST /orders**

```http
POST /api/orders
Authorization: Bearer <token>
Idempotency-Key: 3f1c9a52-0d7e-4b5a-9a51-2b0c1d2e3f40

{ "shippingMethod": "EXPRESS",
  "shippingAddress": { "fullName": "Test User", "line1": "12 Nile St", "city": "Cairo", "country": "EG", "phone": "+201000000000" } }
```

```json
201 { "id": "6660aa11bb22cc33dd44ee55", "userId": "665f1c2a...", "status": "PENDING_PAYMENT",
      "items": [ { "productId": "665e0a1b...", "name": "Blue T-Shirt", "price": 249.99, "quantity": 2 } ],
      "subtotal": 499.98, "shippingFee": 120, "total": 619.98, "shippingMethod": "EXPRESS",
      "shippingAddress": { "...": "..." },
      "statusHistory": [ { "status": "PENDING_PAYMENT", "at": "2026-12-21T10:00:00.000Z", "note": "Order created" } ],
      "createdAt": "...", "updatedAt": "..." }
400 { "statusCode": 400, "error": "Bad Request", "message": "Cart is empty", "path": "/orders", "timestamp": "..." }
409 { "statusCode": 409, "error": "Conflict", "message": "Insufficient stock for product 665e0a1b...", "productId": "665e0a1b...", ... }
502 { "statusCode": 502, "error": "Bad Gateway", "message": "Inventory service unavailable", ... }
```

**GET /orders** → `200 { "items": [ <order>, ... ], "total": 3, "page": 1, "limit": 20 }`; `?status=lost` → `400`.

**GET /orders/:id** → `200 <order>`; another customer → `403`; unknown → `404`.

**PATCH /orders/:id/cancel** → `200 <order with status CANCELLED>`; paid or later → `409 "Only unpaid orders can be cancelled (status is PAID)"`.

**GET /orders/stats/top-products?limit=10** → `200 [ { "productId": "665e0a1b...", "name": "Blue T-Shirt", "unitsSold": 14, "revenue": 3499.86 } ]`

**C8 GET /internal/orders/:id** → `200 { "id", "userId", "status", "total", "items", "createdAt" }`; missing key → `401`.

**C9 PATCH /internal/orders/:id/status** `{ "status": "SHIPPED", "shipmentId": "6663d4e5..." }` → `200 { "id": "...", "status": "SHIPPED" }`; invalid transition → `409`.

**C10 POST /webhooks/payments**

```http
POST http://localhost:4020/webhooks/payments
Content-Type: application/json
X-Webhook-Id: 9b2e6c1e-6f0a-4d9e-8d1a-0c6a5b1f2e33
X-Webhook-Event: payment.succeeded
X-Webhook-Timestamp: 1766311200
X-Webhook-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>.<raw body>")>

{ "id": "9b2e6c1e-...", "type": "payment.succeeded", "createdAt": "2026-12-21T10:00:00.000Z",
  "data": { "paymentId": "6665f6a7...", "orderId": "6660aa11...", "amount": 619.98, "currency": "EGP", "status": "SUCCEEDED" } }
```

`200 { "received": true }` · duplicate → `200 { "received": true, "duplicate": true }` · bad/missing signature or timestamp older than 300 s → `401` · a processing step failed → `500` (Payment retries).

### 3.2 Payment Service

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/payments/methods` | Public | Payment methods (SSG page) |
| POST | `/payments` | JWT | Create a payment for my order |
| GET | `/payments/:id` | JWT, owner or admin | Payment status |
| POST | `/payments/:id/confirm` | JWT, owner only | Mock provider: `{ "outcome": "success" \| "failure" }` → dispatches the webhook |
| GET | `/payments/webhooks/subscriptions` | JWT admin | List subscriptions |
| POST | `/payments/webhooks/subscriptions` | JWT admin | Add a subscription |
| GET | `/payments/webhooks/deliveries?status=&page=&limit=` | JWT admin | Delivery log |
| POST | `/payments/webhooks/deliveries/:id/retry` | JWT admin | Retry a FAILED delivery |

**POST /payments** `{ "orderId": "6660aa11..." }` → `201 { "id": "6665f6a7...", "orderId": "6660aa11...", "userId": "...", "amount": 619.98, "currency": "EGP", "method": "MOCK_CARD", "status": "PENDING", ... }` (existing PENDING payment → `200` with it). Errors: `400` (a client-sent `amount` is rejected), `403` (not your order), `404`, `409 "Order is not payable"`, `502`.

**POST /payments/:id/confirm** `{ "outcome": "success" }` → `200 { ..., "status": "SUCCEEDED", "confirmedAt": "..." }`; `failure` → `"status": "FAILED", "failureReason": "Card declined (simulated)"`. Errors: `400` (outcome), `403`, `409` (not PENDING).

**GET /payments/methods** → `200 [ { "code": "MOCK_CARD", "name": "Card (test mode)", "description": "Simulated card payment — no real card data is ever entered", "available": true }, { "code": "CASH_ON_DELIVERY", "name": "Cash on delivery", "description": "Coming soon", "available": false } ]`

**GET /payments/webhooks/deliveries** → `200 { "items": [ { "id": "...", "eventId": "9b2e6c1e-...", "event": "payment.succeeded", "subscriptionId": "...", "url": "http://localhost:4020/webhooks/payments", "status": "DELIVERED", "attempts": 1, "lastStatusCode": 200, "deliveredAt": "..." } ], "total": 1, "page": 1, "limit": 20 }`

**POST /payments/webhooks/subscriptions** `{ "url": "https://example.com/hook", "events": ["payment.succeeded"] }` → `201 { "id", "url", "events", "active": true, "description", "secret": "<shown once>" }`.

**POST /payments/webhooks/deliveries/:id/retry** → `200 <delivery>`; not FAILED → `409`; invalid id → `400`.

## 4. Database schemas

All collections have `createdAt` / `updatedAt` (`timestamps: true`) unless noted, and are returned with `id` instead of `_id`.

### order_db

**orders**

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | generated **before** saving (used by the stock reservation) |
| `userId` | string | yes | from the JWT (`sub`) |
| `items` | `[{ productId: string, name: string, price: number ≥0, quantity: number ≥1 }]` | yes | snapshot from the cart, `_id: false` |
| `subtotal` | number ≥ 0 | yes | rounded to 2 decimals |
| `shippingFee` | number ≥ 0 | yes | from Shipping C13 |
| `total` | number ≥ 0 | yes | subtotal + fee |
| `status` | enum `PENDING_PAYMENT, PAID, PAYMENT_FAILED, SHIPPED, DELIVERED, CANCELLED` | yes | default `PENDING_PAYMENT` |
| `shippingAddress` | `{ fullName, line1, city, country, phone }` (strings) | yes | |
| `shippingMethod` | string (`STANDARD` / `EXPRESS` / `PICKUP`) | yes | |
| `paymentId` | string | no | set by `payment.succeeded` |
| `shipmentId` | string | no | from Shipping C11 / C9 |
| `trackingNumber` | string | no | from Shipping C11 |
| `statusHistory` | `[{ status: enum, at: Date, note?: string }]` | yes | default `[]` |

Indexes: `{ userId: 1, createdAt: -1 }` (my orders, newest first), `{ status: 1 }` (admin filter, best sellers).

**processed_webhook_events** (no timestamps)

| Field | Type | Required | Notes |
|---|---|---|---|
| `eventId` | string | yes | **unique index** — the webhook idempotency key |
| `type` | string | yes | `payment.succeeded` / `payment.failed` |
| `receivedAt` | Date | yes | default now |

### payment_db

**payments**

| Field | Type | Required | Notes |
|---|---|---|---|
| `orderId` | string | yes | index `{ orderId: 1 }` |
| `userId` | string | yes | the order's owner |
| `amount` | number ≥ 0 | yes | copied from the order (C8) |
| `currency` | string | yes | default `EGP` |
| `method` | string | yes | default `MOCK_CARD` |
| `status` | enum `PENDING, SUCCEEDED, FAILED` | yes | default `PENDING` |
| `failureReason` | string | no | `Card declined (simulated)` |
| `confirmedAt` | Date | no | |

**webhook_subscriptions**

| Field | Type | Required | Notes |
|---|---|---|---|
| `url` | string | yes | index `{ url: 1 }`; the env subscription is upserted by url |
| `events` | string[] | yes | `payment.succeeded`, `payment.failed` |
| `secret` | string | yes | `select: false` — never returned by queries |
| `active` | boolean | yes | default `true` |
| `description` | string | no | default `''` |

**webhook_deliveries**

| Field | Type | Required | Notes |
|---|---|---|---|
| `eventId` | string (UUID) | yes | **unique** |
| `event` | string | yes | |
| `subscriptionId` | string | yes | |
| `url` | string | yes | |
| `payload` | object (Mixed) | yes | `{ id, type, createdAt, data }` |
| `status` | enum `PENDING, DELIVERED, FAILED` | yes | default `PENDING` |
| `attempts` | number | yes | default 0 |
| `lastStatusCode` | number | no | |
| `lastError` | string | no | e.g. `ECONNREFUSED`, `HTTP 500` |
| `nextRetryAt` | Date | no | used to resume after a restart |
| `deliveredAt` | Date | no | |

Index: `{ status: 1, createdAt: -1 }` (delivery log filter).

## 5. Real-time feature — Webhooks (HMAC-signed, with retries)

**What it does.** When the customer clicks **Pay** (or **Simulate failure**) on the mock payment page, Payment immediately POSTs a signed event to Order's webhook URL. Order verifies it and, in the same moment, marks the order PAID, commits the stock, creates the shipment and notifies the customer. If Order is down, Payment keeps retrying with back-off, and admins can watch every attempt in the delivery log.

**Why webhooks (and not the other four lab methods).**

- The event happens on the **provider's** side (Payment), and another **server** (Order) must learn about it right away. A webhook is a server-to-server push over plain HTTP.
- **Short polling / long polling**: Order would have to keep asking Payment "is it paid yet?" — wasted requests and delay, and Payment would have to know about Order's needs.
- **SSE / WebSockets**: designed to push to **browsers** over a long-lived connection; between two back-end services that may sleep or restart (Render free tier), a single HTTP request per event with retries is simpler and more reliable.
- This is exactly how real payment providers (Stripe, PayPal) notify shops.

**Security and reliability**

| Concern | How I handle it | Where |
|---|---|---|
| Authenticity | `X-Webhook-Signature: sha256=` + HMAC-SHA256(secret, `timestamp + "." + rawBody`); Order recomputes it over the **raw** bytes and compares with `crypto.timingSafeEqual` | `payment-service/src/webhooks/webhook-signer.ts`, `order-service/src/orders/guards/webhook-signature.guard.ts` |
| Replay attacks | `X-Webhook-Timestamp` (Unix seconds) is signed and must be within 300 s | `WebhookSignatureGuard` |
| Duplicates | unique `eventId`; `processed_webhook_events` (recorded only after success); every step is idempotent | `OrdersService.handlePaymentEvent` |
| Receiver down | retries after 2 s, 4 s, 8 s … up to `WEBHOOK_MAX_ATTEMPTS` (4), then FAILED; PENDING deliveries resume after a restart; manual retry | `WebhookDispatcherService` |
| Slow receiver | 5 s timeout per attempt; the confirm endpoint answers without waiting for delivery | `WebhookDispatcherService.attempt`, `PaymentsService.confirm` |
| Observability | `webhook_deliveries` log + `/admin/webhooks` page (auto-refresh 5 s) | admin controller + page |

**Event flow**

```mermaid
sequenceDiagram
    participant B as Browser (/checkout/pay/[id])
    participant P as Payment Service
    participant O as Order Service
    participant I as Inventory
    participant S as Shipping
    participant N as Notification
    B->>P: POST /api/payments/:id/confirm {outcome:"success"}
    P->>P: PENDING -> SUCCEEDED (atomic)
    P->>P: dispatch('payment.succeeded') -> delivery PENDING
    P-->>B: 200 payment (does not wait)
    P->>O: POST /webhooks/payments (signed, X-Webhook-*)
    O->>O: WebhookSignatureGuard (HMAC + timestamp) -> DTO -> duplicate check
    O->>O: PENDING_PAYMENT -> PAID
    O->>I: C6 commit stock
    O->>S: C11 create shipment (trackingNumber)
    O-)N: C12 ORDER_PAID (fire-and-forget)
    O->>O: record eventId
    O-->>P: 200 {received:true}
    P->>P: delivery DELIVERED (attempts 1, lastStatusCode 200)
    B->>B: after 1.5 s -> /orders/[orderId] (SSR shows PAID + tracking)
```

Events: `payment.succeeded` (`data: {paymentId, orderId, amount, currency, status:"SUCCEEDED"}`) and `payment.failed` (the same + `failureReason`).

**How to test it (step by step)**

1. **Happy path**: log in, add items to the cart, open `/checkout`, place the order, click **Pay**. The browser lands on `/orders/[id]` showing **PAID** and a tracking number. Open `/admin/webhooks` as admin → the delivery is **DELIVERED**, attempts 1, last code 200.
2. **Retry demo**: stop order-service, pay another order → the delivery log shows **PENDING** with attempts 1, 2, 3, `lastError: ECONNREFUSED` and growing `nextRetryAt`. Start order-service again → the next retry delivers it (or let it reach FAILED and press **Retry**).
3. **Signature test**: in `services/payment-service` run `npm run sign-webhook -- --bad` (wrong signature) and `npm run sign-webhook -- --old` (10-minute-old timestamp); paste each block into `order-service/requests.http` and send → **401**.
4. **Duplicate test**: `npm run sign-webhook -- --order <orderId> --payment <paymentId>`; send the same block twice → the second answer is `{"received":true,"duplicate":true}` and the order is processed once.
5. **Failure path**: click **Simulate failure** → order **PAYMENT_FAILED**, stock released, notification sent; then click **Try paying again** on the order page → **PAID** (see the known limitation in the TODO list).

## 6. Next.js pages

| URL | File | Method | Reason |
|---|---|---|---|
| `/checkout` | `frontend/app/(reham)/checkout/page.tsx` | **CSR** | Interactive form with private data; calls several APIs in sequence from the browser (cart, shipping methods, `POST /orders` with an `Idempotency-Key`, `POST /payments`) |
| `/checkout/pay/[paymentId]` | `frontend/app/(reham)/checkout/pay/[paymentId]/page.tsx` | **CSR** | Mock provider page (TEST MODE, no card fields): pure client interaction (Pay / Simulate failure), then redirect to the order |
| `/admin/webhooks` | `frontend/app/(reham)/admin/webhooks/page.tsx` | **CSR** | Admin dashboard of live operational data; re-fetches the delivery log every 5 s, Retry button |
| `/orders` | `frontend/app/(reham)/orders/page.tsx` | **SSR** (`dynamic = 'force-dynamic'`) | Personal (login cookie) and must be exactly current — statuses change when webhooks arrive |
| `/orders/[id]` | `frontend/app/(reham)/orders/[id]/page.tsx` | **SSR** (`dynamic = 'force-dynamic'`) | Private and changes the moment a webhook arrives (PAID, tracking number); timeline, items, address, `/track/...` link, Pay/Cancel buttons |
| `/payment-methods` | `frontend/app/(reham)/payment-methods/page.tsx` | **SSG** (`dynamic = 'force-static'`, `cache: 'force-cache'`) | Fixed per release; built once |
| `/best-sellers` | `frontend/app/(reham)/best-sellers/page.tsx` | **ISR** (`revalidate = 300`) | Public, same for everyone, changes slowly; regenerated at most every 5 minutes |

Components (`frontend/components/reham/`): `AddressForm`, `OrderStatusTimeline`, `StatusBadge`, `CancelOrderButton`, `PayOrderButton`, `types.ts`, `nav-links.ts` (Orders, Best sellers, Payment methods, Webhooks for admins).

`npm run build` output (local build):

```
├ ○ /admin/webhooks                      2.89 kB         106 kB
├ ○ /best-sellers                          131 B         103 kB          5m      1y
├ ○ /checkout                            3.19 kB         109 kB
├ ƒ /checkout/pay/[paymentId]            2.44 kB         105 kB
├ ƒ /orders                                167 B         106 kB
├ ƒ /orders/[id]                          1.7 kB         108 kB
├ ○ /payment-methods                       131 B         103 kB
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

(The CSR pages are a static shell — `○` — whose data is fetched in the browser; `/checkout/pay/[paymentId]` shows `ƒ` only because of its dynamic segment, its data is still loaded client-side.)

## 7. NestJS components

### Order Service

| Component | Class | File |
|---|---|---|
| Module | `OrdersModule` | `services/order-service/src/orders/orders.module.ts` |
| Controller | `OrdersController` | `services/order-service/src/orders/orders.controller.ts` |
| Controller | `InternalOrdersController` | `services/order-service/src/orders/internal-orders.controller.ts` |
| Controller | `WebhooksController` | `services/order-service/src/orders/webhooks.controller.ts` |
| Service | `OrdersService` | `services/order-service/src/orders/orders.service.ts` |
| Service (client) | `CartClient` | `services/order-service/src/orders/clients/cart.client.ts` |
| Service (client) | `InventoryClient` | `services/order-service/src/orders/clients/inventory.client.ts` |
| Service (client) | `ShippingClient` | `services/order-service/src/orders/clients/shipping.client.ts` |
| Service (client) | `NotificationClient` | `services/order-service/src/orders/clients/notification.client.ts` |
| DTO | `CreateOrderDto`, `AddressDto` | `services/order-service/src/orders/dto/create-order.dto.ts`, `address.dto.ts` |
| DTO | `UpdateOrderStatusDto` | `services/order-service/src/orders/dto/update-order-status.dto.ts` |
| DTO | `PaymentWebhookDto`, `PaymentWebhookDataDto` | `services/order-service/src/orders/dto/payment-webhook.dto.ts` |
| DTO | `ListOrdersQueryDto`, `TopProductsQueryDto` | `services/order-service/src/orders/dto/list-orders-query.dto.ts` |
| Pipe (custom) | `ParseOrderStatusPipe` | `services/order-service/src/orders/pipes/parse-order-status.pipe.ts` |
| Interceptor (custom) | `IdempotencyInterceptor` | `services/order-service/src/orders/interceptors/idempotency.interceptor.ts` |
| Guard (custom) | `OrderOwnerGuard` | `services/order-service/src/orders/guards/order-owner.guard.ts` |
| Guard (custom) | `WebhookSignatureGuard` | `services/order-service/src/orders/guards/webhook-signature.guard.ts` |
| Guard (custom) | `InternalApiKeyGuard` | `services/order-service/src/orders/guards/internal-api-key.guard.ts` |
| Schemas | `Order`, `ProcessedWebhookEvent` | `services/order-service/src/orders/schemas/` |
| State machine | `canTransition()` | `services/order-service/src/orders/constants/order-status.ts` |

### Payment Service

| Component | Class | File |
|---|---|---|
| Module | `PaymentsModule` | `services/payment-service/src/payments/payments.module.ts` |
| Module | `WebhooksModule` | `services/payment-service/src/webhooks/webhooks.module.ts` |
| Controller | `PaymentsController` | `services/payment-service/src/payments/payments.controller.ts` |
| Controller | `WebhooksAdminController` | `services/payment-service/src/webhooks/webhooks-admin.controller.ts` |
| Service | `PaymentsService` | `services/payment-service/src/payments/payments.service.ts` |
| Service | `WebhookDispatcherService` | `services/payment-service/src/webhooks/webhook-dispatcher.service.ts` |
| Service | `WebhookSubscriptionsService` | `services/payment-service/src/webhooks/webhook-subscriptions.service.ts` |
| Service (client) | `OrderClient` | `services/payment-service/src/payments/clients/order.client.ts` |
| DTO | `CreatePaymentDto` | `services/payment-service/src/payments/dto/create-payment.dto.ts` |
| DTO | `ConfirmPaymentDto` | `services/payment-service/src/payments/dto/confirm-payment.dto.ts` |
| DTO | `CreateSubscriptionDto` | `services/payment-service/src/webhooks/dto/create-subscription.dto.ts` |
| DTO | `ListDeliveriesQueryDto` | `services/payment-service/src/webhooks/dto/list-deliveries-query.dto.ts` |
| Pipe (custom) | `ParseObjectIdPipe` | `services/payment-service/src/payments/pipes/parse-object-id.pipe.ts` |
| Interceptor (custom) | `LoggingInterceptor` | `services/payment-service/src/payments/interceptors/logging.interceptor.ts` |
| Guard (custom) | `PaymentOwnerGuard` | `services/payment-service/src/payments/guards/payment-owner.guard.ts` |
| Guard (custom) | `RolesGuard` + `@Roles()` | `services/payment-service/src/payments/guards/roles.guard.ts`, `roles.decorator.ts` |
| Signer | `signWebhook()` | `services/payment-service/src/webhooks/webhook-signer.ts` |
| Schemas | `Payment`, `WebhookSubscription`, `WebhookDelivery` | `services/payment-service/src/**/schemas/` |

Base pieces used in both: the global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), `JwtAuthGuard` + `@CurrentUser()`, `AllExceptionsFilter`.

## 8. Integration

| Direction | Contract | Endpoint | Payload | On failure |
|---|---|---|---|---|
| Order → Cart (Zain) | C3 | `GET /internal/cart/:userId` | — → `{userId, items, subtotal}` | 5 s timeout; 5xx/network → `502 Cart service unavailable` (checkout stops, nothing saved) |
| Order → Cart | C4 | `DELETE /internal/cart/:userId` | — → 204 | logged only; the order is valid anyway |
| Order → Shipping (Retaj) | C13 | `GET /shipping/methods` (public) | — → `[{code, name, price, etaDays}]` | `502`; unknown method → `400` |
| Order → Inventory (Abdelrahman) | C5 | `POST /internal/reservations` | `{orderId, items:[{productId, quantity}]}` | `409` passed to the user with `productId` (nothing saved); `502` |
| Order → Inventory | C6 | `POST /internal/reservations/:orderId/commit` | — | webhook answers `500` so Payment retries; a `409` (reservation already released) is logged and the order stays PAID |
| Order → Inventory | C7 | `POST /internal/reservations/:orderId/release` | — | checkout compensation (logged if it fails); cancel/payment.failed → error so it can be retried |
| Order → Shipping | C11 | `POST /internal/shipments` | `{orderId, userId, methodCode, address}` → `{id, trackingNumber, status}` | webhook answers `500`, Payment retries; C11 is idempotent per order |
| Order → Notification (Zain) | C12 | `POST /internal/notifications` | `{audience:"user", userId, type, title, message, link}` | fire-and-forget: caught and logged, never breaks checkout |
| Payment → Order | C8 | `GET /internal/orders/:id` | — → `{id, userId, status, total, items, createdAt}` | `404 Order not found`; other → `502 Order service unavailable` |
| Payment → Order | C10 | `POST /webhooks/payments` (webhook) | signed event | retries 2 s/4 s/8 s, then FAILED + manual retry |
| Shipping (Retaj) → Order | C9 | `PATCH /internal/orders/:id/status` | `{status: SHIPPED\|DELIVERED, shipmentId?}` → `{id, status}` | `409` invalid transition, `404`, `401` without key |
| Chat (Retaj) → Order | C8 | `GET /internal/orders/:id` | — | `404`, `401` |

Every `/internal/*` call sends `x-internal-api-key`; all teammate URLs come from `*_SERVICE_URL` env vars (the mock server during development, the real services on integration day — no code change).

## 9. Deployment

Everything is deployed and reachable online. Users open **one link**, the website; the website talks only to the API Gateway, and the gateway forwards each request to the right service.

| Component | Platform | Live URL |
|---|---|---|
| **Order Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-order.onrender.com — health: https://cs425am-order.onrender.com/health |
| **Payment Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-payment.onrender.com — health: https://cs425am-payment.onrender.com/health |
| Frontend (shared) | Vercel | https://cs425am-shop.vercel.app |
| API Gateway (shared) | Render | https://cs425am-gateway.onrender.com — all services: https://cs425am-gateway.onrender.com/health/all |
| Auth Service (shared) | Render | https://cs425am-auth.onrender.com |
| Databases | MongoDB Atlas, cluster `cs425-cluster` (login `reham`) | `order_db`, `payment_db` |

**How it is deployed.** The repository root contains `render.yaml` (a Render *Blueprint*). It creates all services in one step from the `main` branch, and every merge into `main` redeploys automatically (Vercel does the same for the frontend). Settings for my services:

| Setting | Order Service | Payment Service |
|---|---|---|
| Root Directory | `services/order-service` | `services/payment-service` |
| Build Command | `npm ci --include=dev && npm run build` | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:prod` | `npm run start:prod` |
| Health Check Path | `/health` | `/health` |

`--include=dev` is needed because `NODE_ENV=production` would otherwise skip the Nest CLI that the build uses. `PORT` is not set: Render provides it.

**Environment variable names** (values are never committed):

- **Order Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `CART_SERVICE_URL`, `INVENTORY_SERVICE_URL`, `SHIPPING_SERVICE_URL`, `NOTIFICATION_SERVICE_URL`, `PAYMENT_WEBHOOK_SECRET`
- **Payment Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `ORDER_SERVICE_URL`, `ORDER_WEBHOOK_URL`, `PAYMENT_WEBHOOK_SECRET`, `WEBHOOK_MAX_ATTEMPTS`
- **Frontend (Vercel)**: `NEXT_PUBLIC_API_URL`, `API_URL`, `NEXT_PUBLIC_WS_URL`

`JWT_SECRET`, `INTERNAL_API_KEY` and `PAYMENT_WEBHOOK_SECRET` are generated once by Render in the shared environment group `cs425-shared`, so every service gets the same value and nobody has to type or share them. `MONGODB_URI` was entered privately in the Render dashboard. The `*_SERVICE_URL` values are the public Render URLs above.

`ORDER_WEBHOOK_URL` is the **public** order-service URL + `/webhooks/payments` = `https://cs425am-order.onrender.com/webhooks/payments`. `PAYMENT_WEBHOOK_SECRET` is generated once by Render in the shared environment group, so it is identical in both services. `WEBHOOK_MAX_ATTEMPTS` = 7 on Render (code default 4), so a sleeping order-service has time to wake up.

> Free Render services sleep after 15 minutes without traffic. Before a demo, open the gateway `/health/all` link and wait about a minute until every service shows `"up"`.

Live health checks (screenshots from the deployed services):

![health-order](screenshots/reham/health-order.png)
![health-payment](screenshots/reham/health-payment.png)

## 10. Run & test locally

```bash
# once, from the repository root: put the Atlas password into both .env files
npm run db:password -- reham
# then set JWT_SECRET, INTERNAL_API_KEY (from Abdelrahman) and the same PAYMENT_WEBHOOK_SECRET in both .env files

# mock server for teammates' services (PowerShell: $env:MOCK_USER_ID="<my user id>"; npm start)
cd mocks && npm install && MOCK_USER_ID=<my user id> npm start

cd services/order-service   && npm install && npm run start:dev   # http://localhost:4020/health
cd services/payment-service && npm install && npm run start:dev   # http://localhost:4021/health
cd frontend && npm install && npm run dev                          # http://localhost:3000

# unit tests
cd services/order-service   && npm test    # 55 tests
cd services/payment-service && npm test    # 32 tests

# signed webhook for manual tests
cd services/payment-service && npm run sign-webhook -- --order <orderId> --payment <paymentId>
```

`.env` names to fill: see section 9. Requests for every endpoint (including the ones that should fail) are in `services/order-service/requests.http` and `services/payment-service/requests.http`.

### Screenshots

![health order](screenshots/reham/health-order.png)
![health payment](screenshots/reham/health-payment.png)
![checkout](screenshots/reham/checkout.png)
![mock payment page](screenshots/reham/pay.png)
![order paid with tracking](screenshots/reham/order-paid.png)
![orders list](screenshots/reham/orders.png)
![webhook delivered](screenshots/reham/webhooks-delivered.png)
![webhook retries](screenshots/reham/webhooks-retry.png)
![payment methods](screenshots/reham/payment-methods.png)
![best sellers](screenshots/reham/best-sellers.png)
![build output](screenshots/reham/build.png)
![atlas collections](screenshots/reham/atlas.png)

Screenshots to take (put them in `docs/individual/screenshots/reham/`):

1. `/health` of both services on the live URLs (`"database": "up"`).
2. 2–3 endpoint calls per service from `requests.http` (checkout 201, cancel, C8; create payment, confirm, delivery log).
3. The real-time feature: payment page and `/admin/webhooks` side by side (DELIVERED), and the retry demo (PENDING with attempts 1, 2, 3 and `ECONNREFUSED`, then DELIVERED).
4. Signature tests: 401 for a bad signature and an old timestamp; duplicate → `duplicate: true`.
5. Each of my pages: `/checkout`, `/checkout/pay/[id]`, `/admin/webhooks`, `/orders`, `/orders/[id]`, `/payment-methods`, `/best-sellers`.
6. `npm run build` output of the frontend showing my routes as Static / Dynamic / revalidate.
7. My MongoDB collections in Atlas (`order_db`, `payment_db`).

## TODO before submission

- Take the remaining screenshots from the **live** site (they need a logged-in user): `checkout.png`, `pay.png`, `order-paid.png`, `orders.png`, `webhooks-delivered.png`, `webhooks-retry.png`, `best-sellers.png` (after at least one paid order), `build.png`, `atlas.png`.
- Run the full checkout on the live site once (cart → checkout → pay → PAID → shipment → notification) and keep the screenshots.
- **Known limitation to agree with Abdelrahman (Inventory):** after `payment.failed` my service releases the stock (C7). If the customer then pays successfully, C6 commit answers `409` because the reservation is RELEASED. My receiver keeps the order PAID and logs the problem, but the stock is not decremented. Fix options: Order releases stock only on cancel, or Inventory allows re-reserving a RELEASED reservation.
- **Phone format (with Retaj):** shipping (C11) accepts only `+` and 8–15 digits; checkout must send the phone in that form (strip spaces/dashes), otherwise a paid order gets no shipment.
- The `IdempotencyInterceptor` cache is in memory (one instance); in production it would live in Redis or MongoDB with a TTL.
- Export this file to PDF for submission.
