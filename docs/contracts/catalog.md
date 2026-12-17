# Catalog contracts (provider: catalog-service, Abdelrahman)

All `/internal/*` requests need the header `x-internal-api-key: <INTERNAL_API_KEY>`. Errors use the standard format `{statusCode, error, message, path, timestamp}`.

## C1 — `GET /products/:id` (public)

Used by: cart-service (Zain), review-service and wishlist-service (Ziad).

```json
200 { "id": "665e0a1b2c3d4e5f6a7b8c9d", "name": "Blue T-Shirt", "slug": "blue-t-shirt", "price": 249.99,
      "images": ["https://picsum.photos/seed/blue-t-shirt/600"], "categoryId": "665d0f1e2a3b4c5d6e7f8091", "isActive": true }
404 { "statusCode": 404, "error": "Not Found", "message": "Product not found", ... }
```
Inactive products are returned with `isActive: false` (consumers decide what to do).

## C2 — `POST /internal/products/batch`

Used by: wishlist-service, review-service (Ziad), inventory-service.

```json
Request  { "ids": ["665e0a1b2c3d4e5f6a7b8c9d", "665e0a1b2c3d4e5f6a7b8c9e"] }     (max 100 ids)
200      [ { "id": "665e0a1b2c3d4e5f6a7b8c9d", "name": "Blue T-Shirt", "price": 249.99, "image": "https://...", "isActive": true } ]
```
Unknown ids are skipped (no error).
