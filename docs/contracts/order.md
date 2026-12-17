# Order contracts (provider: order-service, Reham)

All `/internal/*` requests need the header `x-internal-api-key: <INTERNAL_API_KEY>`. Errors use the standard format `{statusCode, error, message, path, timestamp}`.

## C8 — `GET /internal/orders/:id`

Used by: payment-service (Reham), chat-service (Retaj).

```json
200 { "id": "6660aa11bb22cc33dd44ee55", "userId": "665f1c2a...", "status": "PENDING_PAYMENT", "total": 619.98,
      "items": [ { "productId": "665e0a1b...", "name": "Blue T-Shirt", "price": 249.99, "quantity": 2 } ],
      "createdAt": "2026-12-21T10:00:00.000Z" }
404 Order not found
```

## C9 — `PATCH /internal/orders/:id/status`

Used by: shipping-service (Retaj).

```json
Request { "status": "SHIPPED", "shipmentId": "6663d4e5..." }        status: SHIPPED | DELIVERED
200     { "id": "6660aa11...", "status": "SHIPPED" }
409     invalid transition (e.g. DELIVERED before SHIPPED)
```

## C10 — `POST /webhooks/payments` (webhook, called directly by payment-service — no gateway route)

Headers: `X-Webhook-Id`, `X-Webhook-Event`, `X-Webhook-Timestamp` (Unix seconds), `X-Webhook-Signature: sha256=<hex>`
where the signature is HMAC-SHA256(`PAYMENT_WEBHOOK_SECRET`, `<timestamp>.<raw body>`).

```json
{ "id": "9b2e6c1e-6f0a-4d9e-8d1a-0c6a5b1f2e33", "type": "payment.succeeded", "createdAt": "2026-12-21T10:00:00.000Z",
  "data": { "paymentId": "6665f6a7...", "orderId": "6660aa11...", "amount": 619.98, "currency": "EGP", "status": "SUCCEEDED" } }
→ 200 { "received": true }   (duplicate eventId → { "received": true, "duplicate": true })
→ 401 bad signature / timestamp older than 300 s;  500 processing failed (payment-service retries)
```
Event types: `payment.succeeded`, `payment.failed` (data also has `failureReason`).
