# Internal API contracts (service-to-service)

These are the **only** calls services make to each other. All of them go **directly** from one service to another (not through the gateway) using the teammate's `*_SERVICE_URL` environment variable, and every `/internal/*` request must carry the header `x-internal-api-key: <INTERNAL_API_KEY>`. The gateway refuses any public request whose path contains `/internal/`. If you need a call that is not in this table, ask Abdelrahman first — do not invent one.

| # | Caller → Owner | Method & path (on owner) | Request body | Success response |
|---|---|---|---|---|
| C1 | Cart, Review (Zain, Ziad) → Catalog (Abdelrahman) | `GET /products/:id` (public) | — | `200 {id, name, slug, price, images, categoryId, isActive}` · `404` if missing |
| C2 | Wishlist, Inventory → Catalog | `POST /internal/products/batch` | `{ "ids": ["<productId>", ...] }` | `200 [{id, name, price, image, isActive}]` (unknown ids are skipped) |
| C3 | Order (Reham) → Cart (Zain) | `GET /internal/cart/:userId` | — | `200 {userId, items:[{productId, name, price, quantity}], subtotal}` |
| C4 | Order → Cart | `DELETE /internal/cart/:userId` | — | `204` |
| C5 | Order → Inventory (Abdelrahman) | `POST /internal/reservations` | `{ "orderId", "items":[{"productId","quantity"}] }` | `201 {orderId, status:"RESERVED"}` · `409 {message, productId}` if not enough stock |
| C6 | Order → Inventory | `POST /internal/reservations/:orderId/commit` | — | `200 {orderId, status:"COMMITTED"}` |
| C7 | Order → Inventory | `POST /internal/reservations/:orderId/release` | — | `200 {orderId, status:"RELEASED"}` |
| C8 | Payment, Chat (Reham, Retaj) → Order (Reham) | `GET /internal/orders/:id` | — | `200 {id, userId, status, total, items, createdAt}` |
| C9 | Shipping (Retaj) → Order | `PATCH /internal/orders/:id/status` | `{ "status":"SHIPPED" \| "DELIVERED", "shipmentId"?: "..." }` | `200 {id, status}` |
| C10 | Payment → Order (**webhook**) | `POST /webhooks/payments` | signed event (see Reham's section) | `200 {received:true}` |
| C11 | Order → Shipping (Retaj) | `POST /internal/shipments` | `{ "orderId","userId","methodCode","address":{...} }` | `201 {id, trackingNumber, status:"CREATED"}` |
| C13 | Order (Reham) → Shipping (Retaj) | `GET /shipping/methods` (public) | — | `200 [{code, name, price, etaDays}]` |
| C12 | Order, Shipping, Inventory, Chat → Notification (Zain) | `POST /internal/notifications` | `{ "audience":"user"\|"admin", "userId"?, "type", "title", "message", "link"? }` | `201 {id}` |

**Notification `type` values:** `ORDER_CREATED`, `ORDER_PAID`, `ORDER_PAYMENT_FAILED`, `ORDER_CANCELLED`, `SHIPMENT_UPDATED`, `LOW_STOCK`, `SUPPORT_REPLY`.

**Resilience rule:** calls to Notification (C12) are *fire-and-forget*: wrap them in `try/catch`, log the error and continue. A broken Notification service must never break checkout or shipping. All other calls use a 5-second timeout and map failures to `502 Bad Gateway` (or `409` where stated).

**Order status values:** `PENDING_PAYMENT → PAID → SHIPPED → DELIVERED`, plus `PAYMENT_FAILED` and `CANCELLED`.
**Shipment status values:** `CREATED → PACKED → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED` (forward only).

## Files

| Provider | File | Contracts |
|---|---|---|
| catalog-service (Abdelrahman) | [catalog.md](catalog.md) | C1, C2 |
| inventory-service (Abdelrahman) | [inventory.md](inventory.md) | C5, C6, C7 |
| cart-service (Zain) | [cart.md](cart.md) | C3, C4 |
| order-service (Reham) | [order.md](order.md) | C8, C9, C10 |
| shipping-service (Retaj) | [shipping.md](shipping.md) | C11, C13 |
| notification-service (Zain) | [notification.md](notification.md) | C12 |

During development every one of these is answered by the mock server (`mocks/`, http://localhost:4999).
A change to a contract needs a pull request approved by the consumers **and** an update of the mock.
