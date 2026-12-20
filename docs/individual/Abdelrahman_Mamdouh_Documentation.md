# Abdelrahman Mamdouh — Individual Documentation (CS425 E-Commerce)

> DRAFT. Before submitting: fill the live URLs (section 9), add the screenshots (section 10), and check that every example still matches your final code.

## 1. Overview

I implemented two microservices.

**Catalog service** (`services/catalog-service`, port 4010, database `catalog_db`) owns categories and products.
- Customers can browse categories, search products by text, filter them by category and price range, sort them and page through the results.
- Admins create categories, and create, update and soft-delete products. A deleted product is marked `isActive: false`, so old orders and carts still resolve it.
- Business rules:
  - slugs are generated from names and are unique;
  - category names are unique (409 on duplicates);
  - prices are ≥ 0;
  - the public list shows active products only, but `GET /products/:id` returns inactive products too (contract C1).
- It exposes `POST /internal/products/batch` (contract C2), so other services can get many products in one call.

**Inventory service** (`services/inventory-service`, port 4011, database `inventory_db`) owns stock levels and stock reservations.
- Each product has `quantity` (units in the warehouse) and `reserved` (units held for unpaid orders), so `available = quantity − reserved`.
- Admins set quantities and low-stock thresholds.
- Order service (Reham) reserves stock at checkout (C5), commits it when the order is paid (C6) and releases it when the order is cancelled or payment fails (C7).
- Reservations are all-or-nothing, safe under concurrent checkouts (no overselling) and idempotent.
- When available stock falls to the threshold or below, admins get one `LOW_STOCK` notification.
- My real-time feature, **long polling**, pushes stock changes to customers (product page) and admins (inventory dashboard).

## 2. Architecture diagram

```mermaid
flowchart LR
  B[Browser / Next.js frontend] -->|/api/*| GW[API Gateway :4000]
  GW --> CAT[Catalog service :4010]
  GW --> INV[Inventory service :4011]
  CAT --> CDB[(catalog_db)]
  INV --> IDB[(inventory_db)]
  INV -->|C2 POST /internal/products/batch| CAT
  ORD[Order service - Reham] -->|C5 / C6 / C7 reservations| INV
  CART[Cart service - Zain] -->|C1 / C2 product data| CAT
  INV -->|C12 LOW_STOCK| NOTIF[Notification service - Zain]
  REV[Review / Wishlist - Ziad] -->|C1 / C2| CAT
```

The gateway strips `/api` and blocks every `/internal/...` path. Service-to-service calls go directly to the service with the `x-internal-api-key` header.

## 3. API endpoints

### Catalog service

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | public | Service + DB status |
| GET | `/categories` | public | List all categories |
| POST | `/categories` | admin | Create a category (`{name, description?}`) → 201, 409 on duplicates |
| GET | `/products?search=&category=&minPrice=&maxPrice=&sort=newest\|price_asc\|price_desc&page=1&limit=12` | public | Search / filter / paginate active products |
| GET | `/products/admin?status=all\|active\|inactive&search=&page=` | admin | Admin list incl. hidden (soft-deleted) products; `Cache-Control: no-store`. Static route, declared before `/:id` |
| GET | `/products/:id` | public | One product (C1), inactive products included; 400 bad id, 404 unknown |
| POST | `/products` | admin | Create a product |
| PATCH | `/products/:id` | admin | Update any field (incl. `isActive`) |
| DELETE | `/products/:id` | admin | Soft delete → 204 |
| POST | `/internal/products/batch` | internal key | C2: `{ids:[...]}` (max 100) → `[{id,name,price,image,isActive}]`, unknown ids skipped |

Example: `GET /api/products?search=headphones&limit=2` returns:
```json
{ "items": [ { "id": "665f…", "name": "Wireless Headphones", "slug": "wireless-headphones", "price": 1499, "categoryId": "665e…", "images": ["https://picsum.photos/…"], "isActive": true } ], "total": 1, "page": 1, "limit": 2 }
```

### Inventory service

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | public | Service + DB status |
| GET | `/inventory/:productId` | public | Current stock view |
| GET | `/inventory/:productId/changes?sinceVersion=N` | public | **Long poll** for one product |
| GET | `/inventory?lowOnly=true` | admin | All stock rows with product names + `serverTime` |
| GET | `/inventory/changes?since=<ms>` | admin | **Long poll**: every row changed after `since` |
| PUT | `/inventory/:productId` | admin | `{quantity, lowStockThreshold?}`; 404 product not in catalog, 409 if quantity < reserved |
| POST | `/internal/reservations` | internal key | C5: `{orderId, items:[{productId,quantity}]}` → 201 `{orderId,status:"RESERVED",items}` or 409 `{message,productId}` |
| POST | `/internal/reservations/:orderId/commit` | internal key | C6 → 200 COMMITTED (idempotent; 404 unknown; 409 if released) |
| POST | `/internal/reservations/:orderId/release` | internal key | C7 → 200 RELEASED (idempotent) |

Example stock view:
```json
{ "productId": "665f…", "quantity": 10, "reserved": 2, "available": 8, "inStock": true, "lowStock": false, "lowStockThreshold": 5, "version": 7 }
```
Long poll answers: `{ "changed": true, "stock": { … } }` or, after 25 s without a change, `{ "changed": false, "version": 7 }`.

All requests (including error cases) are in `requests.http` of each service.

## 4. Database schemas

**catalog_db.categories**: `name` String (required, unique), `slug` String (required, unique, lowercase), `description` String (default ""), timestamps.

**catalog_db.products**:
- `name` String (required, 2–120 characters);
- `slug` String (required, unique);
- `description` String (≤ 2000 characters);
- `price` Number (required, ≥ 0);
- `categoryId` ObjectId → categories (required);
- `images` [String];
- `isActive` Boolean (default true);
- timestamps.

Indexes: text index on name + description, `{categoryId, isActive}`, `{price}`.

**inventory_db.stock**:
- `productId` String (required, unique);
- `quantity` Number (≥ 0);
- `reserved` Number (≥ 0);
- `lowStockThreshold` Number (default 5);
- `lowStockNotified` Boolean;
- `version` Number (incremented on every change; used by long polling);
- timestamps.

Indexes: `productId` (unique), `updatedAt`.

**inventory_db.reservations**:
- `orderId` String (required, unique);
- `items` [{`productId` String, `quantity` Number ≥ 1}];
- `status` enum RESERVED | COMMITTED | RELEASED;
- timestamps.

## 5. Real-time feature — Long polling

**Why long polling.**
- Stock changes are rare, small and one-way (server → browser), so a WebSocket's two-way channel isn't needed.
- Plain short polling would send a request every few seconds even when nothing changes.
- With long polling, the browser sends one plain HTTP request and the server holds it open until something changes, so an update arrives almost instantly.
- It works through the gateway and Render with no extra protocol, and it falls back gracefully because each answer is an ordinary JSON response.
- My teammates already cover WebSockets (chat), SSE (reviews) and the others, so this shows a different method.

**Event flow (product page).**
1. `LiveStock` loads `GET /inventory/:id` and remembers `version`.
2. It calls `GET /inventory/:id/changes?sinceVersion=version`.
3. The server registers a waiter in `StockWatchService` **first**, then reads the DB. If the version is already newer, it answers at once, so no change is missed between the two steps.
4. Otherwise the request waits. Any change (admin PUT, reservation, commit, release) increments `version` and calls `afterChange()` → `stockWatch.notify(productId)`, which resolves every waiter, so every open browser gets `{changed:true, stock}` immediately.
5. If nothing happens for 25 s (`LONG_POLL_TIMEOUT_MS`), the server answers `{changed:false}`. The browser immediately asks again.
6. If the browser leaves the page, `AbortController` cancels the request. The server sees `res.on('close')` and removes the waiter, so no memory leak.
7. On a network error, the client waits 3 s and retries.

The admin dashboard uses the same mechanism with `GET /inventory/changes?since=<serverTime>`. The cursor is the server's own clock, so clock differences between the client and the server don't matter.

**How to test.**
1. Open `/products/<id>` in two browser windows.
2. In a third window, open `/admin/inventory` as admin, or send the PUT from `requests.http`.
3. Change the quantity. Both product windows update within a second, and the row flashes yellow on the dashboard.
4. In DevTools → Network you can see the `changes` request stay pending, then complete.

## 6. Next.js pages

| URL | File | Rendering | Reason |
|---|---|---|---|
| `/categories` | `app/(abdelrahman)/categories/page.tsx` | SSG | Categories almost never change → built once at build time, served as static HTML |
| `/products` | `app/(abdelrahman)/products/page.tsx` | SSR | Depends on the search/filters in the URL and needs fresh prices → rendered per request; SEO-friendly |
| `/products/[id]` | `app/(abdelrahman)/products/[id]/page.tsx` | ISR (revalidate 60) | Product details change rarely → static speed, refreshed in the background every 60 s; 12 newest pre-built, others built on first visit. Stock/reviews stream live on top |
| `/admin/inventory` | `app/(abdelrahman)/admin/inventory/page.tsx` | CSR | Private admin page, needs the token, changes constantly with the live feed → nothing to pre-render |
| `/admin/products` | `app/(abdelrahman)/admin/products/page.tsx` | CSR | Private admin tool (create / edit / hide / restore products, add categories); needs the token, nothing to pre-render |
| `/account` | `app/(abdelrahman)/account/page.tsx` | SSR | The logged-in user's own profile + counters (orders, cart, wishlist, unread notifications) → private, per request |
| `/` (home, shared) | `app/page.tsx` | ISR (revalidate 60) | Real categories + 8 newest products, static speed, refreshed every 60 s without a rebuild |

Shared files (owner Abdelrahman): `app/layout.tsx` (header + footer), `app/error.tsx` (error boundary with "Try again"),
`app/global-error.tsx` (if the root layout fails), `app/loading.tsx` (skeleton while an SSR page renders), `app/not-found.tsx`,
`components/shared/` (`Navbar` with live cart badge, `Footer`, `AuthForm`, `icons`, `events`), `app/globals.css` (design system).

Components: `components/abdelrahman/` — `LiveStock`, `useInventoryFeed`, `ProductPurchase` (LiveStock + quantity + Add to cart, disabled when out of stock), `ProductGrid`, `ProductCard`, `ProductGallery`, `SearchBar` (filter sidebar), `SortSelect`, `Breadcrumbs`, `AddToCartButton`, `ProductForm`, `CategoryForm`, `types`, `nav-links`.

## 7. NestJS components

| Type | Catalog service | Inventory service |
|---|---|---|
| Modules | `CategoriesModule` (`src/categories/categories.module.ts`), `ProductsModule` (`src/products/products.module.ts`) | `InventoryModule` (`src/inventory/inventory.module.ts`), `ReservationsModule` (`src/reservations/reservations.module.ts`) |
| Controllers | `CategoriesController`, `ProductsController`, `InternalProductsController` | `InventoryController`, `InternalReservationsController` |
| Services | `CategoriesService`, `ProductsService` | `InventoryService`, `StockWatchService`, `ReservationsService`, `CatalogClient`, `NotificationClient` |
| DTOs | `CreateCategoryDto`, `CreateProductDto`, `UpdateProductDto`, `QueryProductsDto`, `BatchIdsDto` | `SetStockDto`, `ListStockQueryDto`, `CreateReservationDto` + `ReservationItemDto` |
| Guards (custom) | `RolesGuard` + `@Roles()` (`src/shared-in-service/guards/`), `InternalApiKeyGuard` | `RolesGuard` + `@Roles()`, `InternalApiKeyGuard` (`src/common-custom/guards/`) |
| Pipes (custom) | `ParseObjectIdPipe` (`src/shared-in-service/pipes/parse-object-id.pipe.ts`) | `ParseNonNegativeIntPipe`, `ParseObjectIdPipe` (`src/common-custom/pipes/`) |
| Interceptors (custom) | `CacheControlInterceptor` (`src/shared-in-service/interceptors/cache-control.interceptor.ts`) — `Cache-Control: public, max-age=30` on successful GETs | `LoggingInterceptor` (`src/common-custom/interceptors/logging.interceptor.ts`) — logs method, URL, status and duration |
| Base (shared) | `JwtAuthGuard`, `AllExceptionsFilter`, global `ValidationPipe` | same |

Note: the task PDF called the inventory query DTO `ChangesQueryDto`. In the code, the list filter is `ListStockQueryDto`, and the long-poll parameters are validated by `ParseNonNegativeIntPipe`.

## 8. Integration

| Direction | Call | Payload | On failure |
|---|---|---|---|
| Inventory → Catalog | C2 `POST /internal/products/batch` | `{ids}` (sent in chunks of 100, the contract maximum) | PUT stock → 502; admin list still works without names |
| Inventory → Notification (Zain) | C12 `POST /internal/notifications` | `{audience:"admin", type:"LOW_STOCK", title, message, link:"/admin/inventory"}` | Fire-and-forget: logged, never fails the stock change |
| Order (Reham) → Inventory | C5 / C6 / C7 | see section 3 | 409 tells the order service which product is short; all calls idempotent so retries are safe |
| Cart (Zain), Review/Wishlist (Ziad) → Catalog | C1 `GET /products/:id`, C2 batch (Review, Wishlist) | — | 404 / skipped ids for unknown products |
| Frontend `/products/[id]` | renders Ziad's `LiveReviews` and `WishlistButton`, calls Zain's `POST /cart/items` | `{productId, quantity:1}` | Error message shown next to the button |

Outgoing calls use a 5 s timeout (`HttpModule.register({timeout:5000})`).

## 9. Deployment

Everything is deployed and reachable online. Users open **one link**, the website; the website talks only to the API Gateway, and the gateway forwards each request to the right service.

| Component | Platform | Live URL |
|---|---|---|
| **Catalog service** (mine) | Render, free web service (Frankfurt) | https://cs425am-catalog.onrender.com — health: https://cs425am-catalog.onrender.com/health |
| **Inventory service** (mine) | Render, free web service (Frankfurt) | https://cs425am-inventory.onrender.com — health: https://cs425am-inventory.onrender.com/health |
| Frontend (shared) | Vercel | https://cs425am-shop.vercel.app |
| API Gateway (shared) | Render | https://cs425am-gateway.onrender.com — all services: https://cs425am-gateway.onrender.com/health/all |
| Auth Service (shared) | Render | https://cs425am-auth.onrender.com |
| Databases | MongoDB Atlas, cluster `cs425-cluster` (login `abdelrahman`) | `catalog_db`, `inventory_db` |

**How it is deployed.** The repository root contains `render.yaml` (a Render *Blueprint*). It creates all services in one step from the `main` branch, and every merge into `main` redeploys automatically (Vercel does the same for the frontend). Settings for my services:

| Setting | Catalog service | Inventory service |
|---|---|---|
| Root Directory | `services/catalog-service` | `services/inventory-service` |
| Build Command | `npm ci --include=dev && npm run build` | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:prod` | `npm run start:prod` |
| Health Check Path | `/health` | `/health` |

`--include=dev` is needed because `NODE_ENV=production` would otherwise skip the Nest CLI that the build uses. `PORT` is not set: Render provides it.

**Environment variable names** (values are never committed):

- **Catalog service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`
- **Inventory service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `CATALOG_SERVICE_URL`, `NOTIFICATION_SERVICE_URL`, `LONG_POLL_TIMEOUT_MS`
- **Frontend (Vercel)**: `NEXT_PUBLIC_API_URL`, `API_URL`, `NEXT_PUBLIC_WS_URL`

`JWT_SECRET`, `INTERNAL_API_KEY` and `PAYMENT_WEBHOOK_SECRET` are generated once by Render in the shared environment group `cs425-shared`, so every service gets the same value and nobody has to type or share them. `MONGODB_URI` was entered privately in the Render dashboard. The `*_SERVICE_URL` values are the public Render URLs above.

> Free Render services sleep after 15 minutes without traffic. Before a demo, open the gateway `/health/all` link and wait about a minute until every service shows `"up"`.

Live health checks (screenshots from the deployed services):

![health-catalog](screenshots/abdelrahman/health-catalog.png)
![health-inventory](screenshots/abdelrahman/health-inventory.png)

## 10. Run & test locally

```bash
cd services/catalog-service && npm install && cp .env.example .env   # fill the password with: npm run db:password -- abdelrahman (from repo root)
npm run start:dev          # http://localhost:4010/health
npm run seed               # 4 categories + 12 products
cd ../inventory-service && npm install && cp .env.example .env
# set CATALOG_SERVICE_URL=http://localhost:4010 to seed from the real catalog
npm run start:dev          # http://localhost:4011/health
npm run seed               # stock for every product
npm test                   # in each service
cd ../../frontend && npm run dev   # http://localhost:3000/products
```

Screenshots (page and health screenshots taken from the running app; the ones still missing are listed in the TODO):
- ![health catalog](screenshots/abdelrahman/health-catalog.png) ![health inventory](screenshots/abdelrahman/health-inventory.png)
- ![product search](screenshots/abdelrahman/products-search.png) ![reserve 409](screenshots/abdelrahman/reserve-409.png)
- ![long polling](screenshots/abdelrahman/long-polling-two-windows.png) ![network pending](screenshots/abdelrahman/long-poll-network.png)
- ![home](screenshots/abdelrahman/page-home.png) ![categories](screenshots/abdelrahman/page-categories.png) ![products](screenshots/abdelrahman/page-products.png) ![product](screenshots/abdelrahman/page-product.png) ![admin inventory](screenshots/abdelrahman/page-admin-inventory.png)
- ![admin products](screenshots/abdelrahman/page-admin-products.png) ![account](screenshots/abdelrahman/page-account.png)
- ![build output](screenshots/abdelrahman/next-build.png) ![atlas](screenshots/abdelrahman/atlas-collections.png)

## TODO before submission

- Take the remaining screenshots by hand on the **live** site: `reserve-409.png` (REST client), `long-polling-two-windows.png` and `long-poll-network.png` (two browser windows + DevTools Network), `next-build.png` (terminal), `atlas-collections.png` (Atlas UI).
- Export this file to PDF for submission.
