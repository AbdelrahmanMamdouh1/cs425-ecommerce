# Integration note — Cart (C3, C4) and Notification (C12) — Zain Salem

Every call below goes **directly** to my service (never through the gateway, which answers 404 for `/internal/`)
and must send the header `x-internal-api-key: <INTERNAL_API_KEY>` (same value in every service).
Missing or wrong key → `401 {"message":"Invalid internal API key"}`.

## For Reham (Order service) — `CART_SERVICE_URL` (local: `http://localhost:4050`)

### C3 — `GET {CART_SERVICE_URL}/internal/cart/:userId`
```http
GET http://localhost:4050/internal/cart/665f1c2ab3d4e5f6a7b8c9d0
x-internal-api-key: <INTERNAL_API_KEY>
```
```json
200 { "userId": "665f1c2ab3d4e5f6a7b8c9d0",
      "items": [ { "productId": "665e0a1b2c3d4e5f6a7b8c9d", "name": "Blue T-Shirt", "price": 249.99, "quantity": 2 } ],
      "subtotal": 499.98 }
```
A user without a cart gets `"items": []`, `"subtotal": 0` — never 404.

### C4 — `DELETE {CART_SERVICE_URL}/internal/cart/:userId`
```http
DELETE http://localhost:4050/internal/cart/665f1c2ab3d4e5f6a7b8c9d0
x-internal-api-key: <INTERNAL_API_KEY>
```
`204 No Content` (also when the cart was already empty).

## For Reham (Order), Retaj (Shipping, Chat), Abdelrahman (Inventory) — `NOTIFICATION_SERVICE_URL` (local: `http://localhost:4051`)

### C12 — `POST {NOTIFICATION_SERVICE_URL}/internal/notifications` (fire-and-forget: try/catch, log, continue)
```http
POST http://localhost:4051/internal/notifications
x-internal-api-key: <INTERNAL_API_KEY>
Content-Type: application/json

{ "audience": "user", "userId": "665f1c2ab3d4e5f6a7b8c9d0", "type": "ORDER_PAID",
  "title": "Payment received", "message": "Your order #A1B2 has been paid.", "link": "/orders/6660aa11b2c3d4e5f6a7b8c9" }
```
```json
201 { "id": "6661b2c3d4e5f6a7b8c9d0e1" }
400 validation error, e.g. audience "user" without userId, unknown type
```
- `audience`: `"user"` (needs `userId`) or `"admin"` (every admin sees it; no `userId`).
- `type`: `ORDER_CREATED`, `ORDER_PAID`, `ORDER_PAYMENT_FAILED`, `ORDER_CANCELLED`, `SHIPMENT_UPDATED`, `LOW_STOCK`, `SUPPORT_REPLY`.
- `title` 3–100 chars, `message` 1–500 chars, `link` optional and must start with `/`.
- The user sees it in the navbar bell within ~10 s (short polling).
