# Zain Salem — Individual Documentation (CS425 E-commerce)

**Services:** Cart Service (`services/cart-service`, port 4050, `cart_db`) · Notification Service (`services/notification-service`, port 4051, `notification_db`)
**Real-time feature:** HTTP short polling (notification bell) · **Pages:** `/cart` (CSR), `/notifications` (SSR), `/notification-types` (SSG), `/trending` (ISR)

---

## 1. Overview

I implemented two NestJS microservices. Each one has its own MongoDB database that no other service reads.

### Cart Service
Keeps **one shopping cart per logged-in user**: add a product, change its quantity, remove it, empty the cart, and see the subtotal. It also gives the Order service the cart at checkout and clears it afterwards.

Main business rules:
- One cart per user (`userId` unique). A user without a cart gets an empty cart, never 404.
- When adding a product the service calls Catalog `GET /products/:id` (C1): unknown → 404 "Product not found", `isActive: false` → 400 "Product is not available", Catalog down / timeout → 502 "Catalog service unavailable".
- The cart stores a **snapshot** of name, price and image. It never reads Catalog's database.
- Adding a product that is already in the cart increases its quantity. The quantity per item must stay between 1 and 20, and the limit is checked after the increase.
- `subtotal` (rounded to 2 decimals) and `itemCount` are computed on every read. They are never stored.
- The user id always comes from the JWT (`user.sub`), never from the body.
- `GET /cart/stats/popular` is public. `/internal/*` needs the internal API key.

**Owns:** collection `carts`.

### Notification Service
Stores short messages that other services create ("Payment received", "Shipment updated", "Low stock…") and lets each user list them, count the unread ones and mark them as read.

Main business rules:
- Only other services can create notifications (`POST /internal/notifications` + internal key).
- `audience` is `user` (requires `userId`) or `admin` (visible to every admin).
- A customer sees only their own `audience=user` notifications. An admin also sees all `audience=admin` notifications. One private helper (`visibleTo`) applies this rule to every query.
- Marking someone else's notification as read returns 404, so the service doesn't reveal that it exists.
- `type` is one of 7 values. The `notification_types` collection is seeded at start-up with an idempotent upsert.

**Owns:** collections `notifications`, `notification_types`.

It is loosely coupled: callers don't wait for it (fire-and-forget), and if it is down the shop keeps working.

## 2. Architecture diagram

```mermaid
flowchart TB
  FE["Next.js frontend (Vercel)<br/>/cart CSR · /notifications SSR<br/>/notification-types SSG · /trending ISR<br/>NotificationBell (short polling, 10 s)"]
  GW["API Gateway :4000<br/>/api/cart/* · /api/notifications/*<br/>(blocks /internal/)"]
  subgraph ZAIN["My services (Zain)"]
    CART["Cart Service :4050"]
    NOTIF["Notification Service :4051"]
    CDB[("cart_db<br/>carts")]
    NDB[("notification_db<br/>notifications, notification_types")]
  end
  CAT["Catalog Service<br/>(Abdelrahman)"]
  ORD["Order Service<br/>(Reham)"]
  SHIP["Shipping Service<br/>(Retaj)"]
  INV["Inventory Service<br/>(Abdelrahman)"]

  FE -->|HTTPS + JWT| GW
  GW --> CART
  GW --> NOTIF
  CART --- CDB
  NOTIF --- NDB
  CART -->|"C1 GET /products/:id (price snapshot)"| CAT
  ORD -->|"C3 GET /internal/cart/:userId<br/>C4 DELETE /internal/cart/:userId"| CART
  ORD -->|"C12 POST /internal/notifications"| NOTIF
  SHIP -->|"C12 (SHIPMENT_UPDATED)"| NOTIF
  INV -->|"C12 (LOW_STOCK)"| NOTIF
```

## 3. API endpoints

Through the gateway add `/api` in front (`http://localhost:4000/api/cart`). Internal endpoints are called **directly** (never through the gateway) with `x-internal-api-key`. Errors use the base format `{statusCode, error, message, path, timestamp}`.

### Cart Service (port 4050)

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| GET | `/cart` | JWT | My cart with subtotal | — | `200 {"userId":"665f…","items":[],"subtotal":0,"itemCount":0}` |
| POST | `/cart/items` | JWT | Add a product (or increase its quantity) | `{"productId":"665e0a1b2c3d4e5f6a7b8c9d","quantity":2}` | `201 {"userId":"665f…","items":[{"productId":"665e…","name":"Blue T-Shirt","price":249.99,"image":"https://…","quantity":2}],"subtotal":499.98,"itemCount":2,"updatedAt":"…"}` |
| PATCH | `/cart/items/:productId` | JWT | Set the quantity | `{"quantity":5}` | `200` updated cart · `400` ParseQuantityPipe · `404 "Item not in cart"` |
| DELETE | `/cart/items/:productId` | JWT | Remove an item | — | `200` updated cart · `404` |
| DELETE | `/cart` | JWT | Empty my cart | — | `204` |
| GET | `/cart/stats/popular?limit=5` | Public | Products in the most carts (ISR page) | — | `200 [{"productId":"665e…","name":"Wireless Headphones","timesInCarts":2,"totalQuantity":6}]` |
| GET | `/internal/cart/:userId` | Internal | C3: cart for checkout | — | `200 {"userId":"665f…","items":[{"productId":"665e…","name":"Blue T-Shirt","price":249.99,"quantity":7}],"subtotal":1749.93}` |
| DELETE | `/internal/cart/:userId` | Internal | C4: clear after order | — | `204` |

Errors on `POST /cart/items`: 400 (validation, inactive product, more than 20 after the increase), 401, 404 (product not found), 502 (Catalog down). Every response carries the header `X-Response-Time: <ms>ms`.

### Notification Service (port 4051)

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| POST | `/internal/notifications` | Internal | C12: create a notification | `{"audience":"user","userId":"665f…","type":"ORDER_PAID","title":"Payment received","message":"Your order #A1B2 has been paid.","link":"/orders/6660…"}` | `201 {"id":"6661b2c3d4e5f6a7b8c9d0e1"}` · `401` · `400` |
| GET | `/notifications?page=1&limit=20&unreadOnly=false` | JWT | My notifications, newest first | — | `200 {"items":[{"id":"…","audience":"user","type":"ORDER_PAID","title":"Payment received","message":"…","link":"/orders/…","read":false,"createdAt":"…"}],"total":1,"page":1,"limit":20}` |
| GET | `/notifications/unread-count` | JWT | Unread count (short-polled every 10 s) | — | `200 {"count":1,"latestId":"6b2552aa5cc76a80c7f5d05f","serverTime":"…"}` |
| PATCH | `/notifications/read-all` | JWT | Mark all mine as read | — | `200 {"updated":3}` |
| PATCH | `/notifications/:id/read` | JWT | Mark one as read | — | `200` updated notification · `400 "Invalid id"` · `404` |
| GET | `/notifications/types` | Public | The 7 notification types (SSG page) | — | `200 [{"code":"ORDER_PAID","description":"Sent when a payment for your order succeeds.","audience":"user"}, …]` |

All requests, including the ones that should fail, are in each service's `requests.http`.

## 4. Database schemas

### `cart_db.carts`
| Field | Type | Rules |
|---|---|---|
| userId | string | required, **unique index** |
| items | CartItem[] | default `[]` (embedded, `_id: false`) |
| items[].productId | string | required (Catalog product id) |
| items[].name | string | required, snapshot |
| items[].price | number | required, ≥ 0, snapshot |
| items[].image | string | optional snapshot (`images[0]` from Catalog) |
| items[].quantity | number | required, integer 1–20 |
| createdAt / updatedAt | Date | automatic (`timestamps: true`) |

### `notification_db.notifications`
| Field | Type | Rules |
|---|---|---|
| audience | string | required, enum `user` \| `admin` |
| userId | string | required when audience = `user` |
| type | string | required, enum of the 7 types |
| title | string | required, 3–100 chars |
| message | string | required, 1–500 chars |
| link | string | optional, relative URL (starts with `/`) |
| read | boolean | default `false` |
| createdAt / updatedAt | Date | automatic |
| *indexes* | | `{userId:1, read:1}`, `{audience:1, read:1}`, `{createdAt:-1}` |

### `notification_db.notification_types`
| Field | Type | Rules |
|---|---|---|
| code | string | required, **unique** |
| description | string | required |
| audience | string | `user` \| `admin` |

## 5. Real-time feature — HTTP short polling

**Method:** the browser repeats an ordinary `GET /api/notifications/unread-count` every 10 seconds.

**Why I chose it:**
- Notifications are not urgent. A delay of up to 10 s is fine for "your order shipped".
- It is the simplest method. Plain stateless GETs work through the gateway, proxies and the Render free tier, and no connection stays open. Long polling, SSE and WebSockets keep a connection open and are more complex. Webhooks are server-to-server and cannot reach a browser.
- Each poll is tiny: `countDocuments` on the indexed `{userId, read}` field.
- The cost is one request every 10 s per open tab. I reduce it by pausing while the tab is hidden and slowing to 30 s after an error.

**Event flow:**
1. The Order service receives a payment webhook and calls `POST /internal/notifications` (`ORDER_PAID`, `userId`). My service saves it with `read:false`.
2. `NotificationBell` (`frontend/components/zain/NotificationBell.tsx`) calls `GET /api/notifications/unread-count` on mount and then every `POLL_INTERVAL_MS = 10000`.
3. The gateway forwards the request. `JwtAuthGuard` identifies the user and the service returns `{count, latestId, serverTime}`.
4. If `count` went up or `latestId` changed (not on the first poll), the bell fetches `GET /api/notifications?limit=1&unreadOnly=true` and shows a toast for 5 s. The red badge shows `count` ("9+" above 9).
5. Clicking the bell opens `/notifications`. "Mark all as read" calls `PATCH /api/notifications/read-all`, and the next poll shows 0.

Client rules in the code: the bell polls only when a token cookie exists. It never sends two requests at the same time (an `inFlight` ref). It skips polls while `document.visibilityState === 'hidden'` and polls at once when the tab becomes visible again. After an error it waits 30 s. All timers are cleared on unmount.

| Direction | Message | Payload |
|---|---|---|
| Browser → server, every 10 s | `GET /api/notifications/unread-count` | — (JWT header) |
| Server → browser | `200` | `{"count":3,"latestId":"6661…","serverTime":"…"}` |
| Browser → server, only on change | `GET /api/notifications?limit=1&unreadOnly=true` | — |

**How to test:**
1. Log in and open any page. The bell shows no badge.
2. DevTools → Network: `unread-count` repeats every 10 s. ![polling](screenshots/zain/polling-network.png)
3. Run `POST /internal/notifications` from `services/notification-service/requests.http` with your user id (the `sub` of your JWT).
4. Within 10 s the badge shows 1 and a toast appears. ![toast](screenshots/zain/bell-toast.png)
5. Switch tabs for 30 s: requests pause, then resume when you come back. Stop the notification service: polls continue every 30 s with errors, and the bell recovers when you restart it.

## 6. Next.js pages

| URL | File | Method | Reason |
|---|---|---|---|
| `/cart` | `frontend/app/(zain)/cart/page.tsx` | **CSR** (`'use client'`, `useEffect` + `clientFetch`) | Private and highly interactive data that changes with each click. No SEO value. Updated in the browser without reloading |
| `/notifications` | `frontend/app/(zain)/notifications/page.tsx` | **SSR** (`dynamic = 'force-dynamic'`, `requireUser` + `serverFetch`) | User-specific and must be fresh on every visit, so it is rendered per request with the user's cookie |
| `/notification-types` | `frontend/app/(zain)/notification-types/page.tsx` | **SSG** (`dynamic = 'force-static'`, `fetch(…, { cache: 'force-cache' })`) | The types change only when the code changes, so the page is built once and served as static HTML |
| `/trending` | `frontend/app/(zain)/trending/page.tsx` | **ISR** (`revalidate = 120`) | Public data that changes slowly: static speed, regenerated in the background every 2 minutes. Shows "Last generated at" |

Components: `NotificationBell.tsx` (short polling), `MarkAllReadButton.tsx`, `CartItemRow.tsx`, `types.ts`, and `nav-links.ts` (Cart, Trending).

`npm run build` output (my routes):
```
├ ○ /cart
├ ○ /notification-types
├ ƒ /notifications
└ ○ /trending                              2m      1y
```
![build](screenshots/zain/frontend-build.png)

## 7. NestJS components

### Cart Service
| Component | Class | File |
|---|---|---|
| Module | `CartModule` | `services/cart-service/src/cart/cart.module.ts` |
| Controller | `CartController` (JWT + public popular) | `src/cart/cart.controller.ts` |
| Controller | `InternalCartController` (internal key) | `src/cart/internal-cart.controller.ts` |
| Service (provider) | `CartService` | `src/cart/cart.service.ts` |
| Service (provider) | `CatalogClient` (HttpService, 5 s timeout) | `src/cart/clients/catalog.client.ts` |
| DTO | `AddCartItemDto`, `PopularQueryDto` | `src/cart/dto/add-cart-item.dto.ts`, `src/cart/dto/popular-query.dto.ts` |
| Pipe (custom) | `ParseQuantityPipe` (+ global `ValidationPipe`) | `src/cart/pipes/parse-quantity.pipe.ts` |
| Interceptor (custom) | `TimingInterceptor` (`X-Response-Time`) | `src/cart/interceptors/timing.interceptor.ts` |
| Guard (custom) | `InternalApiKeyGuard` (+ base `JwtAuthGuard`) | `src/cart/guards/internal-api-key.guard.ts` |
| Schema | `Cart`, `CartItem` | `src/cart/schemas/cart.schema.ts` |

### Notification Service
| Component | Class | File |
|---|---|---|
| Module | `NotificationsModule` (imported in `app.module.ts`) | `services/notification-service/src/notifications/notifications.module.ts` |
| Controller | `NotificationsController` | `src/notifications/notifications.controller.ts` |
| Controller | `InternalNotificationsController` | `src/notifications/internal-notifications.controller.ts` |
| Service (provider) | `NotificationsService` (seeds types in `onModuleInit`) | `src/notifications/notifications.service.ts` |
| DTO | `CreateNotificationDto`, `ListNotificationsQueryDto` | `src/notifications/dto/*.dto.ts` |
| Pipe (custom) | `ParseObjectIdPipe` (+ global `ValidationPipe`) | `src/notifications/pipes/parse-object-id.pipe.ts` |
| Interceptor (custom) | `LoggingInterceptor` (`GET /… -> 200 in 4ms`) | `src/notifications/interceptors/logging.interceptor.ts` |
| Guard (custom) | `InternalApiKeyGuard` (+ base `JwtAuthGuard`) | `src/notifications/guards/internal-api-key.guard.ts` |
| Schemas | `Notification`, `NotificationType` | `src/notifications/schemas/*.schema.ts` |
| Constants | `NOTIFICATION_TYPES`, `NOTIFICATION_TYPE_SEED` | `src/notifications/constants/notification-types.ts` |

In my own words: a **pipe** transforms or validates input before the handler runs. A **guard** decides whether the request may continue. An **interceptor** runs code before and after the handler. A **DTO** describes and validates the request shape. A **module** groups controllers and providers. A **service/provider** holds the business logic and is injected through dependency injection. A **controller** maps HTTP routes to methods.

## 8. Integration with teammates' services

| Call | Direction | Endpoint | Payload / response | On failure |
|---|---|---|---|---|
| C1 | Cart → Catalog (Abdelrahman) | `GET {CATALOG_SERVICE_URL}/products/:id` (public) | → `{id,name,slug,price,images,categoryId,isActive}`. I store `name`, `price` and `images[0]` as a snapshot | 404 → 404 "Product not found". Timeout (5 s) or other error → 502 "Catalog service unavailable". Reading the cart still works because the snapshot is stored |
| C3 | Order (Reham) → Cart | `GET /internal/cart/:userId` + `x-internal-api-key` | → `{userId, items:[{productId,name,price,quantity}], subtotal}` | 401 without the key. An empty cart is returned (never 404) |
| C4 | Order (Reham) → Cart | `DELETE /internal/cart/:userId` + key | → `204` | 401 without the key |
| C12 | Order (Reham), Shipping/Chat (Retaj), Inventory (Abdelrahman) → Notification | `POST /internal/notifications` + key | `{audience,userId?,type,title,message,link?}` → `201 {id}` | Callers treat it as fire-and-forget (try/catch, log, continue), so a broken Notification service never breaks checkout |

The ready-to-send note for teammates is in `docs/individual/Zain_Salem_Integration_Note.md`.

## 9. Deployment

Everything is deployed and reachable online. Users open **one link**, the website; the website talks only to the API Gateway, and the gateway forwards each request to the right service.

| Component | Platform | Live URL |
|---|---|---|
| **Cart Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-cart.onrender.com — health: https://cs425am-cart.onrender.com/health |
| **Notification Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-notification.onrender.com — health: https://cs425am-notification.onrender.com/health |
| Frontend (shared) | Vercel | https://cs425am-shop.vercel.app |
| API Gateway (shared) | Render | https://cs425am-gateway.onrender.com — all services: https://cs425am-gateway.onrender.com/health/all |
| Auth Service (shared) | Render | https://cs425am-auth.onrender.com |
| Databases | MongoDB Atlas, cluster `cs425-cluster` (login `zain`) | `cart_db`, `notification_db` |

**How it is deployed.** The repository root contains `render.yaml` (a Render *Blueprint*). It creates all services in one step from the `main` branch, and every merge into `main` redeploys automatically (Vercel does the same for the frontend). Settings for my services:

| Setting | Cart Service | Notification Service |
|---|---|---|
| Root Directory | `services/cart-service` | `services/notification-service` |
| Build Command | `npm ci --include=dev && npm run build` | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:prod` | `npm run start:prod` |
| Health Check Path | `/health` | `/health` |

`--include=dev` is needed because `NODE_ENV=production` would otherwise skip the Nest CLI that the build uses. `PORT` is not set: Render provides it.

**Environment variable names** (values are never committed):

- **Cart Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `CATALOG_SERVICE_URL`
- **Notification Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`
- **Frontend (Vercel)**: `NEXT_PUBLIC_API_URL`, `API_URL`, `NEXT_PUBLIC_WS_URL`

`JWT_SECRET`, `INTERNAL_API_KEY` and `PAYMENT_WEBHOOK_SECRET` are generated once by Render in the shared environment group `cs425-shared`, so every service gets the same value and nobody has to type or share them. `MONGODB_URI` was entered privately in the Render dashboard. The `*_SERVICE_URL` values are the public Render URLs above.

> Free Render services sleep after 15 minutes without traffic. Before a demo, open the gateway `/health/all` link and wait about a minute until every service shows `"up"`.

Live health checks (screenshots from the deployed services):

![health-cart](screenshots/zain/health-cart.png)
![health-notification](screenshots/zain/health-notification.png)

## 10. Run & test locally

```bash
# once, from the repository root: put the Atlas password into both .env files
npm run db:password -- zain
# then set JWT_SECRET and INTERNAL_API_KEY in services/cart-service/.env and services/notification-service/.env

cd mocks && npm install && npm start                     # mock Catalog etc. on :4999
cd services/cart-service && npm install && npm run start:dev           # :4050
cd services/notification-service && npm install && npm run start:dev   # :4051
cd gateway && npm install && npm run start:dev           # :4000 (plus services/auth-service :4001 for a token)
cd frontend && npm install && npm run dev                # :3000
```

`.env` names: cart `NODE_ENV, PORT, MONGODB_URI, JWT_SECRET, INTERNAL_API_KEY, CATALOG_SERVICE_URL`; notification `NODE_ENV, PORT, MONGODB_URI, JWT_SECRET, INTERNAL_API_KEY`.

**Tests:** `npm test` in each service folder. Cart: 35 tests (service rules, ParseQuantityPipe, guard, TimingInterceptor, CatalogClient). Notification: 20 tests (visibility rules, 404 on another user's notification, idempotent seeding, guard, ParseObjectIdPipe). Manual API tests: `requests.http` in each service.

Screenshots:
- ![health cart](screenshots/zain/health-cart.png) ![health notification](screenshots/zain/health-notification.png)
- ![cart endpoints](screenshots/zain/cart-endpoints.png) ![notification endpoints](screenshots/zain/notification-endpoints.png)
- ![bell polling](screenshots/zain/polling-network.png) ![bell toast](screenshots/zain/bell-toast.png)
- ![/cart](screenshots/zain/page-cart.png) ![/notifications](screenshots/zain/page-notifications.png) ![/notification-types](screenshots/zain/page-notification-types.png) ![/trending](screenshots/zain/page-trending.png)
- ![build](screenshots/zain/frontend-build.png) ![atlas](screenshots/zain/atlas-collections.png)

Screenshots to take: both `/health` pages on the live URLs (`"database":"up"`), 2–3 endpoint calls per service, the Network tab showing `unread-count` every 10 s, the toast with two windows side by side, each of the 4 pages, the `npm run build` route table, and the collections in Atlas.

## TODO before submission

- Take the remaining screenshots from the **live** site (they need a logged-in user): `polling-network.png`, `bell-toast.png`, `cart-endpoints.png`, `notification-endpoints.png`, `page-cart.png`, `page-notifications.png`, `frontend-build.png`, `atlas-collections.png`.
- Add `Cache-Control: no-store` to `GET /notifications` and `GET /notifications/unread-count` (review item Z-1).
- Set your real GitHub email in Git (`git config --global user.email ...`) so new commits count for your account.
- Export this file to PDF for submission.
