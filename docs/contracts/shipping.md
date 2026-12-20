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

**Address rules (as validated by shipping-service):** `fullName` ≤ 100, `line1` ≤ 200, `city` ≤ 100, `country` ≤ 60 characters;
`phone` = optional `+` then **8–15 digits only** (`^\+?\d{8,15}$` — no spaces, dashes or brackets).
The caller must send the phone in this form (e.g. strip spaces/dashes before calling C11); otherwise C11 answers `400`.
*(Clarification added 20 Dec after finding R-2/T-2 in the project review: checkout currently accepts spaces, so a paid order
can fail to get a shipment. Reham/Retaj: agree the fix and confirm this paragraph in the PR.)*

## C13 — `GET /shipping/methods` (public)

```json
200 [ { "code": "STANDARD", "name": "Standard delivery", "price": 50, "etaDays": 5 },
      { "code": "EXPRESS", "name": "Express delivery", "price": 120, "etaDays": 2 },
      { "code": "PICKUP", "name": "Store pickup", "price": 0, "etaDays": 1 } ]
```
