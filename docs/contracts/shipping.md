# Shipping contracts (provider: shipping-service, Retaj)

All `/internal/*` requests need the header `x-internal-api-key: <INTERNAL_API_KEY>`. Errors use the standard format `{statusCode, error, message, path, timestamp}`.

Used by: order-service (Reham).

## C11 — `POST /internal/shipments` (idempotent per orderId)

```json
Request { "orderId": "6660aa11...", "userId": "665f1c2a...", "methodCode": "EXPRESS",
          "address": { "fullName": "Test User", "line1": "12 Nile St", "city": "Cairo", "country": "EG", "phone": "+201000000000" } }
201     { "id": "6663d4e5...", "orderId": "6660aa11...", "trackingNumber": "TRK-20261220-7KQ2ZD", "status": "CREATED",
          "methodCode": "EXPRESS", "estimatedDelivery": "2026-12-22T12:00:00.000Z" }
200     same body if a shipment for this order already exists
400     validation error / unknown methodCode
```

## C13 — `GET /shipping/methods` (public)

```json
200 [ { "code": "STANDARD", "name": "Standard delivery", "price": 50, "etaDays": 5 },
      { "code": "EXPRESS", "name": "Express delivery", "price": 120, "etaDays": 2 },
      { "code": "PICKUP", "name": "Store pickup", "price": 0, "etaDays": 1 } ]
```
