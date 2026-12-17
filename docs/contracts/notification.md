# Notification contract (provider: notification-service, Zain)

All `/internal/*` requests need the header `x-internal-api-key: <INTERNAL_API_KEY>`. Errors use the standard format `{statusCode, error, message, path, timestamp}`.

Used by: order-service (Reham), shipping-service and chat-service (Retaj), inventory-service (Abdelrahman).

## C12 — `POST /internal/notifications` (callers: fire-and-forget)

```json
Request { "audience": "user", "userId": "665f1c2a...", "type": "ORDER_PAID", "title": "Payment received",
          "message": "Your order #A1B2 has been paid.", "link": "/orders/6660aa11..." }
201     { "id": "6661b2c3d4e5f6a7b8c9d0e1" }
400     validation error (audience=user without userId, unknown type, ...)
```
- `audience`: `user` (requires `userId`) or `admin` (all admins see it; no `userId`).
- `type`: `ORDER_CREATED`, `ORDER_PAID`, `ORDER_PAYMENT_FAILED`, `ORDER_CANCELLED`, `SHIPMENT_UPDATED`, `LOW_STOCK`, `SUPPORT_REPLY`.
- `title` 3–100 chars, `message` 1–500 chars, `link` optional (starts with `/`).
