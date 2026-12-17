# Inventory contracts (provider: inventory-service, Abdelrahman)

All `/internal/*` requests need the header `x-internal-api-key: <INTERNAL_API_KEY>`. Errors use the standard format `{statusCode, error, message, path, timestamp}`.

Used by: order-service (Reham).

## C5 — `POST /internal/reservations` (all-or-nothing, idempotent per orderId)

```json
Request { "orderId": "6660aa11bb22cc33dd44ee55", "items": [ { "productId": "665e0a1b2c3d4e5f6a7b8c9d", "quantity": 2 } ] }
201     { "orderId": "6660aa11bb22cc33dd44ee55", "status": "RESERVED", "items": [ ... ] }
409     { "statusCode": 409, "error": "Conflict", "message": "Insufficient stock for product 665e0a1b...", "productId": "665e0a1b...", ... }
```

## C6 — `POST /internal/reservations/:orderId/commit`

`200 { "orderId": "...", "status": "COMMITTED" }` · idempotent · `404` unknown orderId · `409` if already RELEASED.

## C7 — `POST /internal/reservations/:orderId/release`

`200 { "orderId": "...", "status": "RELEASED" }` · idempotent (already released/committed → 200 with current state) · `404` unknown.
