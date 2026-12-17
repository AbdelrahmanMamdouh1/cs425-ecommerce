# Cart contracts (provider: cart-service, Zain)

All `/internal/*` requests need the header `x-internal-api-key: <INTERNAL_API_KEY>`. Errors use the standard format `{statusCode, error, message, path, timestamp}`.

Used by: order-service (Reham).

## C3 — `GET /internal/cart/:userId`

```json
200 { "userId": "665f1c2ab3d4e5f6a7b8c9d0",
      "items": [ { "productId": "665e0a1b2c3d4e5f6a7b8c9d", "name": "Blue T-Shirt", "price": 249.99, "quantity": 2 } ],
      "subtotal": 499.98 }
```
A user without a cart gets `items: []`, `subtotal: 0` (never 404).

## C4 — `DELETE /internal/cart/:userId`

`204 No Content`.
