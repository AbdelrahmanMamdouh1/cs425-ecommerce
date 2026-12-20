# CS425 E-commerce — Pre-submission Project Review

Reviewed: `develop` @ `430c077` plus the working tree (2026-12-20). Deadline: Fri 25 Dec 2026, 23:59 (5 days left).
Working tree had local, **uncommitted** changes: `gateway/src/health.controller.ts` (modified) and the untracked
folders `services/catalog-service/src/{categories,products,shared-in-service}/`. Everything else equals `develop`.

**Update (same day), branch `feature/abdelrahman-catalog-inventory` (not committed yet):** Abdelrahman's catalog,
inventory, pages, long polling, tests and documentation were added and checked; B-1 … B-6 are fixed on this branch
(see the updated rows marked *Update*). Other students' rows are unchanged.

Legend: ✅ done and correct · ⚠️ done with a problem · ❌ missing / broken.
Severity: **BLOCKER** = breaks the build, the demo or a contract · **MAJOR** = loses marks · **MINOR** = polish.

---

## 1. Summary

| Person | Services | Pages | Real-time | NestJS blocks | Tests | Docs | Est. mark /100 |
|---|---|---|---|---|---|---|---|
| **Abdelrahman** (catalog, inventory) — *Update* | ✅ catalog (categories, products, search, C1, C2, seed) and inventory (stock, C5/C6/C7, LOW_STOCK C12, seed); ⚠️ not yet run against Atlas | ✅ 4 pages: /categories SSG, /products SSR, /products/[id] ISR 60 s, /admin/inventory CSR | ✅ long polling (per product + admin feed, `no-store`, waiter cleanup on close) | ✅ | ✅ 25 tests pass (catalog 13, inventory 12) | ✅ 10 sections, URLs/screenshots TODO | **~82** — complete on the branch; not yet committed, merged, run end-to-end or deployed. (Before the update: ~12.) |
| **Reham** (order, payment) | ✅ | ✅ 7 pages (CSR×3, SSR×2, SSG, ISR) | ✅ webhooks, HMAC, retries, delivery log | ✅ | ✅ 87 tests pass (LoggingInterceptor untested) | ✅ 10 sections, URLs/screenshots TODO | **~86** — excellent code; loses deployment marks until deployed; payment-retry stock bug (R-1) |
| **Retaj** (shipping, chat) | ✅ | ✅ 5 pages (CSR×2, SSR, SSG, ISR) | ✅ Socket.IO with JWT, rooms, acks | ✅ | ✅ 111 tests pass | ✅ 10 sections, URLs/screenshots TODO | **~86** — excellent; needs CORS_ORIGIN for Vercel on chat-service (T-1) and deployment |
| **Ziad** (review, wishlist) | ✅ | ✅ 4 pages (CSR, SSR, SSG, ISR) | ✅ *Update:* `LiveReviews` and `WishlistButton` are now rendered on `/products/[id]` (Abdelrahman's branch) | ✅ | ✅ 71 tests pass (LoggingInterceptor untested) | ✅ 10 sections, URLs/screenshots TODO | **~84** once Abdelrahman's branch is merged (was ~78) |
| **Zain** (cart, notification) | ✅ | ✅ 4 pages (CSR, SSR, SSG, ISR) | ⚠️ short polling works, but `unread-count` has no `Cache-Control: no-store` | ⚠️ notification LoggingInterceptor untested | ✅ 55 tests pass | ✅ 10 sections, URLs/screenshots TODO | **~82** — solid; small real-time and test gaps; deployment pending |

Estimates assume today's state: nobody is deployed yet, so everyone gets only partial "deployment" credit (readiness), and
"integration" is capped because the real catalog/inventory services do not exist (only the mock).

### BLOCKER list

*Update:* all six are fixed in the working tree on `feature/abdelrahman-catalog-inventory`; they are closed once that
branch (and the gateway fix B-4) is committed and merged into `develop`.

| # | Owner | Blocker |
|---|---|---|
| B-1 | Abdelrahman | catalog-service has no Products module/controller/service: **C1 `GET /products/:id` and C2 `POST /internal/products/batch` do not exist**. Cart, Review, Wishlist (and Inventory) cannot work against real services. |
| B-2 | Abdelrahman | inventory-service is the base template: **C5/C6/C7 do not exist** → real checkout (Reham) fails with 404 → mapped to 404/502. |
| B-3 | Abdelrahman | No `/products` and `/products/[id]` pages: the shop has **no way to add an item to the cart** (no AddToCart button anywhere) → checkout, orders, payments, shipping, chat-about-order and notifications can't be demoed end-to-end in the browser. 11 links across the app point to `/products...` and 404. |
| B-4 | Abdelrahman (shared) | Committed `gateway/src/health.controller.ts:24` **does not type-check** (`'body' is of type 'unknown'`). It only builds locally because of the uncommitted fix → Render's `npm ci && npm run build` of the gateway would fail. Commit the local change. |
| B-5 | Abdelrahman → Ziad | Ziad's graded real-time component `LiveReviews` (and `WishlistButton`) is not mounted on any page; it can only be demoed once `/products/[id]` renders it. |
| B-6 | Abdelrahman | catalog `src/app.module.ts:36` imports no student module: even the finished CategoriesModule is not served (`GET /categories` → 404). |

---

## 2. Build / test results (Step 1)

`node_modules` were present everywhere (mocks has no dependencies), so `install:all` was not needed.
Node v26.13.0 locally (repo requires ≥22).

| Project | `npm run build` | `npx tsc --noEmit` | `npm test` |
|---|---|---|---|
| gateway | ✅ (only with the uncommitted fix — see B-4) | ✅ (working tree) / ❌ committed: `src/health.controller.ts:24 'body' is of type 'unknown'` | ✅ 1 suite, 2 tests |
| auth-service | ✅ | ✅ | ✅ 1/1 |
| catalog-service | ✅ (WIP code is compiled but not imported) | ✅ | ✅ 1/1 (base health test only) |
| inventory-service | ✅ | ✅ | ✅ 1/1 (base health test only) |
| order-service | ✅ | ✅ | ✅ 6 suites, 55 tests |
| payment-service | ✅ | ✅ | ✅ 6 suites, 32 tests |
| shipping-service | ✅ | ✅ | ✅ 4 suites, 55 tests |
| chat-service | ✅ | ✅ | ✅ 4 suites, 56 tests |
| review-service | ✅ | ✅ | ✅ 6 suites, 48 tests |
| wishlist-service | ✅ | ✅ | ✅ 4 suites, 23 tests |
| cart-service | ✅ | ✅ | ✅ 4 suites, 35 tests |
| notification-service | ✅ | ✅ | ✅ 3 suites, 20 tests |
| mocks (`npm run test:mocks`) | — | — | ✅ "All mock contract checks passed" |
| frontend | ✅ | ✅ | — |

*Update (feature branch, after `npm install`):* gateway ✅ build / ✅ tsc / ✅ 2 tests ·
catalog-service ✅ / ✅ / ✅ 5 suites, 13 tests · inventory-service ✅ / ✅ / ✅ 5 suites, 12 tests (one test mock fixed) ·
frontend ✅ tsc / ✅ build (one type error in `LiveStock.tsx` fixed).

**Frontend route table (`next build`):**

| Route | Type | Revalidate | Owner | Declared | Matches? |
|---|---|---|---|---|---|
| /admin/webhooks | ○ (client shell) | | Reham | CSR | ✅ |
| /best-sellers | ○ | 5m | Reham | ISR | ✅ |
| /checkout | ○ (client shell) | | Reham | CSR | ✅ |
| /checkout/pay/[paymentId] | ƒ (dynamic segment) | | Reham | CSR | ✅ (`'use client'`, data in useEffect) |
| /orders, /orders/[id] | ƒ | | Reham | SSR | ✅ |
| /payment-methods | ○ | | Reham | SSG | ✅ |
| /admin/support, /support/chat | ○ (client shell) | | Retaj | CSR | ✅ |
| /track/[trackingNo] | ƒ | | Retaj | SSR | ✅ |
| /shipping-info | ○ | | Retaj | SSG | ✅ |
| /support | ○ | 1h | Retaj | ISR | ✅ |
| /wishlist | ○ (client shell) | | Ziad | CSR | ✅ |
| /account/reviews | ƒ | | Ziad | SSR | ✅ |
| /review-guidelines | ○ | | Ziad | SSG | ✅ |
| /top-rated | ○ | 5m | Ziad | ISR | ✅ |
| /cart | ○ (client shell) | | Zain | CSR | ✅ |
| /notifications | ƒ | | Zain | SSR | ✅ |
| /notification-types | ○ | | Zain | SSG | ✅ |
| /trending | ○ | 2m | Zain | ISR | ✅ |
| /categories | ○ | | Abdelrahman | SSG | ✅ *Update* |
| /products | ƒ | | Abdelrahman | SSR | ✅ *Update* |
| /products/[id] | ● | 1m | Abdelrahman | ISR (60 s) | ✅ *Update* — the 1m column appears when the build can reach a backend (verified with `API_URL` pointed at the mock: 2 product paths, revalidate 1m); with no backend, `generateStaticParams` returns `[]` and pages are built on first visit |
| /admin/inventory | ○ (client shell) | | Abdelrahman | CSR | ✅ *Update* |

---

## 3. Findings by person

### 3.1 Abdelrahman Mamdouh — catalog (4010), inventory (4011), long polling, shared infra

**Checklist — *Update* (feature branch `feature/abdelrahman-catalog-inventory`)**

| Item | catalog | inventory |
|---|---|---|
| 1. Microservice | ✅ `CategoriesModule, ProductsModule` under the STUDENT comment (`app.module.ts:39-40`); `catalog_db`; text/category/price indexes; DTOs on every body/query; 201/204/400/403/404/409; C1 returns inactive products; C2 skips unknown ids, max 100 | ✅ `InventoryModule, ReservationsModule` (`app.module.ts:39-40`); `inventory_db`; atomic conditional reserve, all-or-nothing with compensation; C5 201 / 409 `{message, productId}`, C6 404/409, C7 idempotent; C12 LOW_STOCK fire-and-forget; C2 with 5 s timeout → 502 |
| 2. Blocks | Guards: `RolesGuard`, `InternalApiKeyGuard`; Pipe: `ParseObjectIdPipe`; Interceptor: `CacheControlInterceptor` (all in `src/shared-in-service/`) ✅ | Guards: `RolesGuard`, `InternalApiKeyGuard`; Pipes: `ParseNonNegativeIntPipe`, `ParseObjectIdPipe`; Interceptor: `LoggingInterceptor` (all in `src/common-custom/`) ✅ |
| 3. Real-time (long polling) | — | ✅ `inventory/stock-watch.service.ts` (register-then-check, timers cleared, `res.on('close')` removes the waiter); `GET /inventory/:productId/changes` and admin `GET /inventory/changes` with `Cache-Control: no-store`, declared before `:productId`; 25 s timeout < gateway 60 s; clients `LiveStock.tsx` and `useInventoryFeed.ts` abort on unmount |
| 4. Pages | ✅ see route table; `await params`/`searchParams`; nav links Products, Categories, Inventory (admin) | |
| 5. Tests | ✅ 13: products service, pipe, roles guard, slugify | ✅ 12: reservations (409 all-or-nothing, idempotency), stock watch (wake + timeout), pipe, guard |
| 6. requests.http | ✅ 18 requests, expect-400/403/404/409, "Contract tests (internal)" C2 + 401 + gateway 404 | ✅ 15 requests, long-poll demo, "Contract tests C5–C7" |
| 7. Docs | ✅ 10 sections; TODO: live URLs, screenshots (`screenshots/abdelrahman/` empty) | |

Demo: open `/products/<id>` in two windows and `/admin/inventory` as admin; change the quantity — both badges and the admin row update within a second (DevTools shows the pending `changes?sinceVersion=` request).

**Fixes made while checking (on the branch)**
- `services/inventory-service/src/inventory/clients/catalog.client.ts` — C2 ids are now sent in chunks of 100 (before, ids after the 100th were silently dropped, so the admin list lost names).
- `services/inventory-service/src/reservations/reservations.service.ts` — two parallel C5 calls with the same orderId could reserve stock twice and fail with a duplicate-key 500; now the loser gives its units back and returns the winner's reservation (C5 is "idempotent per orderId").
- `services/inventory-service/test/internal-api-key.guard.spec.ts` — the test mocked `config.get`, but the guard calls `getOrThrow` (2 failing tests).
- `frontend/components/abdelrahman/LiveStock.tsx` — explicit `Response` types (next build failed with TS7022).
- `frontend/app/(abdelrahman)/products/[id]/page.tsx` — renders Ziad's `WishlistButton` next to `AddToCartButton`; the ISR fetch is now in try/catch with a friendly "can't be loaded" state (AGENTS.md §6).
- `frontend/app/(abdelrahman)/admin/inventory/page.tsx` — `// Rendering:` comment moved above `'use client'`.
- `docs/individual/Abdelrahman_Mamdouh_Documentation.md` — integration table corrected (Order does not call Catalog), WishlistButton and C2 chunking mentioned, finished TODO replaced.

**Remaining for Abdelrahman**
- **MAJOR** — run both services against Atlas (`npm run seed` in catalog, then inventory) and do the full browser flow; nothing has run against a real database yet.
- **MINOR** — `requests.http` (inventory) lacks the "two parallel reservations for the last unit" scenario asked in Prompt 2.
- **MINOR** — C1 answers **400** (ParseObjectIdPipe), not 404, for a *malformed* id; the contract only names 404. All three callers validate ids with `@IsMongoId` before calling, so it cannot happen in practice (the product page shows its 404 page for both).

**Original findings (before the update)**

- **BLOCKER** B-1/B-6 — `services/catalog-service/src/app.module.ts:36`: no modules imported; products feature unfinished.
  *Fix:* finish Prompt 1 (ProductsModule with `ProductsController` incl. `GET /products/:id` with `ParseObjectIdPipe`,
  `InternalProductsController` `POST /internal/products/batch` with `InternalApiKeyGuard`, `src/seed.ts` + `"seed"` script),
  then add `CategoriesModule, ProductsModule` under the STUDENT comment. Commit the untracked folders.
- **BLOCKER** B-2 — inventory-service: implement Prompt 2 (C5 must return **201** and the 409 body
  `{message, productId}`; C6 404/409; C7 idempotent) and import the modules in `app.module.ts:36`.
- **BLOCKER** B-3/B-5 — create the four pages of Prompt 5. `/products/[id]` must render `<LiveStock/>`,
  `<LiveReviews/>` and `<WishlistButton/>` (Ziad) and an `AddToCartButton` (`POST /cart/items {productId, quantity:1}`).
  Fill `components/abdelrahman/nav-links.ts` (Products, Categories, Inventory adminOnly).
- **BLOCKER** B-4 — `gateway/src/health.controller.ts:24`: commit the local cast
  `(await res.json().catch(() => ({}))) as { database?: string }` (verified: without it `tsc` fails).
- **MAJOR** — real-time long polling (Prompt 4): implement `StockWatchService` with `LONG_POLL_TIMEOUT_MS` default 25000
  (< gateway `proxyTimeout` 60 s, `gateway/src/main.ts:69`), `req.on('close')` cleanup, `Cache-Control: no-store`.
- **MAJOR** — unit tests (Prompt 6), requests.http with `### Contract tests` (Prompt 3), documentation (Prompt 8).
- **MAJOR (shared)** — `docs/deployment.md` has no URLs and **no env var names** (Step 5 requires every service's variables there).
  *Fix:* add one table "service → env var names" (copy from each `.env.example`), plus the cross-service ones:
  gateway `CORS_ORIGIN=<vercel url>`, chat `CORS_ORIGIN=<vercel url>`, payment `ORDER_WEBHOOK_URL=<order>/webhooks/payments`,
  frontend `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, `API_URL`.
- **MAJOR (shared)** — `services/auth-service/.env.example:13` and `requests.http:20` commit a usable admin password
  (`ADMIN_PASSWORD=Admin12345`). *Fix:* replace with `<choose-a-strong-password>` and set a different value on Render.
- **MINOR (shared)** — `docs/contracts/README.md:7-8` caller lists disagree with `docs/contracts/catalog.md:7,18`
  (C1 is also called by Wishlist; C2 also by Review). *Fix:* align the README rows.
- **MINOR (shared)** — mock C11 (`mocks/server.mjs:121`) omits `estimatedDelivery`, which the contract's 201 body has;
  mock error bodies omit `path`. *Fix:* add both fields.
- **MINOR (shared)** — SSG pages fetch the gateway at **build time** (`force-static`); if the gateway is asleep or
  `API_URL` is unset on Vercel, the empty state is baked in until the next deploy. *Fix:* open `<gateway>/health/all`
  before triggering the Vercel build; set `API_URL` in Vercel.

### 3.2 Reham Ehab — order (4020), payment (4021), webhooks

| Item | order | payment |
|---|---|---|
| 1. Microservice | ✅ `OrdersModule` at `app.module.ts:38`; `order_db`; schema validation + indexes (`order.schema.ts:119-120`); saga with compensation (`orders.service.ts:48-118`); 502 mapping + 5 s (`clients/http-error.ts`, `orders.module.ts:24`); C12 fire-and-forget (`clients/notification.client.ts:182-194`) | ✅ `payment_db`; amount always from C8 (`payments.service.ts:114`); atomic confirm (`:126-138`); 201/200 on create |
| 2. Blocks | Guards: `InternalApiKeyGuard`, `OrderOwnerGuard`, `WebhookSignatureGuard` (`orders/guards/`); Pipe: `ParseOrderStatusPipe` (`orders/pipes/`); Interceptor: `IdempotencyInterceptor` (`orders/interceptors/`) ✅ | Guards: `PaymentOwnerGuard`, `RolesGuard`; Pipe: `ParseObjectIdPipe`; Interceptor: `LoggingInterceptor` ✅ |
| 3. Real-time (webhooks) | ✅ receiver: raw-body HMAC, `timingSafeEqual`, 300 s replay window (`guards/webhook-signature.guard.ts`), dedupe by eventId | ✅ sender: delivery log, back-off 2/4/8 s, resume on restart, timers `unref` + cleared on destroy (`webhook-dispatcher.service.ts`) |
| 4. Pages | ✅ see route table; comments correct; `await params` ✅ | |
| 5. Tests | ✅ 55 | ✅ 32 (⚠️ `LoggingInterceptor` has no test) |
| 6. requests.http | ✅ 22 requests incl. C8/C9/C10 | ✅ 20 requests |
| 7. Docs | ✅ 10 sections; TODO: live URLs (`:408-411`), 13 screenshots | |

Demo: pay with "Simulate failure" then "Pay" on `/checkout/pay/<id>`; show `/admin/webhooks` deliveries and the order page flipping to PAID with a tracking number.

- **MAJOR R-1** — `services/order-service/src/orders/orders.service.ts:230` releases stock on `payment.failed`, but
  `PAYMENT_FAILED → PAID` is allowed (`constants/order-status.ts:227`). Per contract C6 a commit after release is `409`
  (`docs/contracts/inventory.md`), so a successful retry leaves the order PAID with **no stock decremented** (logged only at `:188`).
  Reham documented it herself (doc "TODO"). *Fix (Reham only, no contract change):* do not call `inventory.release` in
  `onPaymentFailed`; instead release in `cancel()` for both `PENDING_PAYMENT` and `PAYMENT_FAILED` (`orders.service.ts:127`).
  Update the related unit test.
- **MAJOR R-2 / T-2 (found while seeding, 20 Dec)** — phone format differs between checkout and C11. Order's
  `AddressDto` accepts `^\+?[0-9 ()-]{7,20}$` (spaces, dashes, brackets), shipping's C11 `AddressDto` only
  `^\+?\d{8,15}$`. A customer who types `+20 101 234 5678` gets an order that becomes **PAID with no shipment**: the
  webhook handler throws `400` after the PAID transition, and every retry fails the same way (seen live: 15 orders, deliveries
  `FAILED, HTTP 400, attempts 4`). *Fix (agree one rule in `docs/contracts/shipping.md`):* simplest is Reham normalising
  the phone before C11 (`phone.replace(/[^\d+]/g, '')`), or using the same regex in both DTOs.
- **MINOR** — payment `LoggingInterceptor` has no unit test (`test/` mentions only pipe and guards). *Fix:* add a test like Retaj's `custom-blocks.spec.ts`.
- **MINOR** — `WEBHOOK_MAX_ATTEMPTS=4` (`payment-service/.env.example:19`) gives ~14 s of retries; a sleeping Render
  order-service needs ~60 s to wake. *Fix:* set `WEBHOOK_MAX_ATTEMPTS=7` on Render (2+4+…+64 s ≈ 2 min) — env only.

### 3.3 Retaj Tamer — shipping (4030), chat (4031), WebSocket

| Item | shipping | chat |
|---|---|---|
| 1. Microservice | ✅ `shipping_db`; C11 idempotent 201/200 (`internal-shipments.controller.ts:17-22`); forward-only status + C9 first, then save (`shipments.service.ts:148-185`); C12 fire-and-forget | ✅ `chat_db`; C8 snapshot + ownership check (`chat.service.ts:74-77`); 502 mapping (`clients/order.client.ts`) |
| 2. Blocks | Guards: `InternalApiKeyGuard`, `RolesGuard`; Pipes: `ShipmentStatusPipe`, `TrackingNumberPipe`; Interceptor: `TimingInterceptor` ✅ | Guards: `WsJwtGuard`, `RolesGuard`; Pipes: `SanitizeMessagePipe`, `HttpSanitizeMessagePipe`; Interceptor: `LoggingInterceptor` ✅ |
| 3. Real-time (Socket.IO) | | ✅ JWT checked on connect, rooms, acks, persist-then-emit (`chat.gateway.ts`); client disconnects on unmount (`useSupportSocket.ts:49-51`); Socket.IO ping keeps the connection alive |
| 4. Pages | ✅ | |
| 5. Tests | ✅ 55 | ✅ 56 |
| 6. requests.http | ✅ 24 incl. C9/C11/C13 | ✅ 18 (WS events documented in the doc) |
| 7. Docs | ✅ 10 sections; TODO live URLs (`:430-433`), screenshots, "database up" check | |

Demo: customer on `/support/chat`, admin on `/admin/support` in another browser; messages, typing and "agent joined" appear instantly.

- **MAJOR T-1** — chat CORS: `chat.gateway.ts:54` allows only `CORS_ORIGIN` (default `http://localhost:3000`,
  `config/env.validation.ts:7`). Online the browser's Origin is the Vercel URL → Socket.IO handshake refused.
  *Fix:* set `CORS_ORIGIN=https://<frontend>.vercel.app` on Render for chat-service and list it in `docs/deployment.md` and section 9 of the doc.
- **MINOR** — `GET /chat/conversations/:id/messages` returns `{items, limit}` (`chat.controller.ts:67`), not the team list shape
  `{items,total,page,limit}`. Acceptable for cursor paging (`before=`); mention it in the doc.

### 3.4 Ziad Walid — review (4040), wishlist (4041), SSE

| Item | review | wishlist |
|---|---|---|
| 1. Microservice | ✅ `review_db`; unique `{productId,userId}` → 409 (`schemas/review.schema.ts:38`, `reviews.service.ts:70-72`); C1/C2 with 404/502 (`clients/catalog.client.ts`) | ✅ `wishlist_db`; idempotent add (200), 404 on remove, one C2 batch for enrichment |
| 2. Blocks | Guard: `ReviewOwnerGuard`; Pipes: `ParseObjectIdPipe`, `ParseRatingPipe`; Interceptor: `LoggingInterceptor` ✅ | Guard: `WishlistOwnerGuard`; Pipe: `ParseObjectIdPipe`; Interceptor: `TimingInterceptor` ✅ |
| 3. Real-time (SSE) | ✅ server (`review-events.service.ts`: per-product filter, 15 s heartbeat, unsubscribed on disconnect; gateway disables buffering `gateway/src/main.ts:74-77`); client `LiveReviews.tsx:92` closes the EventSource; *Update:* rendered on `/products/[id]` together with `WishlistButton` (Abdelrahman's branch) | |
| 4. Pages | ✅ | |
| 5. Tests | ✅ 48 (⚠️ `LoggingInterceptor` untested) | ✅ 23 |
| 6. requests.http | ✅ 25 incl. contract section | ✅ 20 incl. contract section |
| 7. Docs | ✅ 10 sections; TODO live URLs (`:330-332`), 19 screenshot placeholders | |

Demo: open `/products/<id>` in two windows, post a review in one, it appears in the other without reload.

- ~~**BLOCKER (dependency) B-5**~~ — *Update:* fixed on Abdelrahman's branch; closed when it is merged into `develop`.
  Keep `curl -N http://localhost:4000/api/reviews/stream/<id>` as a fallback demo.
- **MINOR** — review `LoggingInterceptor` has no unit test.
- **MINOR** — `/account/reviews` and `/review-guidelines` are not in `components/ziad/nav-links.ts`; add them so the examiner can reach all 4 pages.
- **MINOR** — `app/(ziad)/wishlist/page.tsx:1` puts `'use client'` before the required `// Rendering:` comment (AGENTS.md §6 says the page *starts* with the comment). Comments may precede the directive — swap the lines.

### 3.5 Zain Salem — cart (4050), notification (4051), short polling

| Item | cart | notification |
|---|---|---|
| 1. Microservice | ✅ `cart_db`; C3 never 404, exact fields (`cart.service.ts:126-133`); C4 204; C1 404/502 (`clients/catalog.client.ts:38-43`); inactive product → 400 | ✅ `notification_db`; C12 DTO matches contract exactly (`dto/create-notification.dto.ts`); admin audience visible to all admins |
| 2. Blocks | Guard: `InternalApiKeyGuard`; Pipe: `ParseQuantityPipe`; Interceptor: `TimingInterceptor` ✅ | Guard: `InternalApiKeyGuard`; Pipe: `ParseObjectIdPipe`; Interceptor: `LoggingInterceptor` ✅ |
| 3. Real-time (short polling) | | ⚠️ `NotificationBell.tsx`: 10 s interval, paused when tab hidden, timers + listener cleaned (`:87-103`) ✅; endpoint `GET /notifications/unread-count` (`notifications.controller.ts:30-34`) sends **no `Cache-Control: no-store`** |
| 4. Pages | ✅ | |
| 5. Tests | ✅ (cart service, client, pipe, guard, interceptor) | ⚠️ `LoggingInterceptor` untested |
| 6. requests.http | ✅ 23 incl. contract section | ✅ 19 incl. contract section |
| 7. Docs | ✅ 10 sections + integration note; TODO live URLs (`:234-237`), 9 screenshots | |

Demo: log in, keep any page open, trigger a notification (place an order or `requests.http` C12) — the bell badge updates within 10 s.

- **MAJOR Z-1** — add `@Header('Cache-Control', 'no-store')` to `unreadCount` and `list` in
  `services/notification-service/src/notifications/notifications.controller.ts:23-34` so browsers/proxies never serve a cached count.
- **MINOR** — notification `LoggingInterceptor` has no unit test.
- **MINOR** — `cart.controller.ts:45,53` `:productId` is not validated as an ObjectId (works — returns 404 "Item not in cart" — but a pipe would give 400).
- **MINOR** — `/notification-types` is not linked anywhere (`components/zain/nav-links.ts`); `app/(zain)/cart/page.tsx:1` has `'use client'` before the `// Rendering:` comment.

---

## 4. Shared / integration (Step 3)

| Contract | Provider | Callers | Result |
|---|---|---|---|
| C1 `GET /products/:id` | ✅ *Update:* `products.controller.ts:24-27`, returns inactive products too, 404 `Product not found` | cart `catalog.client.ts`, review `catalog.client.ts:195`, wishlist `catalog.client.ts` — path, 404→404, else 502 ✅ | ✅ (malformed id → 400, see 3.1) |
| C2 `POST /internal/products/batch` | ✅ *Update:* `internal-products.controller.ts`, key guard, 200, `[{id,name,price,image,isActive}]`, unknown skipped, max 100 | review `catalog.client.ts:215`, wishlist, inventory (chunks of 100) — key ✅ | ✅ |
| C3 `GET /internal/cart/:userId` | ✅ `internal-cart.controller.ts:15` | order `cart.client.ts:36` ✅ | ✅ match |
| C4 `DELETE /internal/cart/:userId` 204 | ✅ `:21-24` | order `cart.client.ts:46` ✅ | ✅ |
| C5 `POST /internal/reservations` 201/409 | ✅ *Update:* 201 `{orderId,status:"RESERVED",items}`, 409 `{message,productId}`, idempotent per orderId | order `inventory.client.ts:122` keeps `productId` on 409 ✅ | ✅ |
| C6/C7 commit/release | ✅ *Update:* 200; C6 404 unknown / 409 released; C7 idempotent | order `inventory.client.ts:131,142` ✅ | ✅ (contract-correct; R-1 is on the order side) |
| C8 `GET /internal/orders/:id` | ✅ `internal-orders.controller.ts:13`, shape `orders.service.ts:308-317` | payment `order.client.ts:52`, chat `order.client.ts:63` ✅ | ✅ |
| C9 `PATCH /internal/orders/:id/status` | ✅ DTO SHIPPED/DELIVERED, 409 invalid transition | shipping `order.client.ts:250` — 404/409 kept, else 502 ✅ | ✅ |
| C10 `POST /webhooks/payments` | ✅ signature/timestamp/dedupe | payment dispatcher — headers `X-Webhook-Id/Event/Timestamp/Signature` ✅ | ✅ (not routed by the gateway — correct) |
| C11 `POST /internal/shipments` 201/200 | ✅ | order `shipping.client.ts:245` ✅ | ✅ (mock lacks `estimatedDelivery` — MINOR) |
| C12 `POST /internal/notifications` 201 | ✅ | order, shipping, chat, inventory (*Update:* `audience:"admin"`, `LOW_STOCK`, link `/admin/inventory`) — try/catch ✅ | ✅ |
| C13 `GET /shipping/methods` | ✅ | order `shipping.client.ts:235` ✅, frontend SSG ✅ | ✅ |

- **Gateway routes** (`gateway/src/routes.ts:8-20`) cover every public prefix used by the services and frontend
  (`/products`, `/categories`, `/inventory`, `/orders`, `/payments` incl. `/payments/webhooks/*`, `/shipments`, `/shipping`,
  `/chat`, `/socket.io`, `/reviews`, `/wishlist`, `/cart`, `/notifications`, `/auth`). `/internal/` is blocked (`main.ts:54-59`) ✅.
- **Frontend → gateway only** ✅: all calls use `clientFetch`/`serverFetch`/`SERVER_API_URL`/`API_URL`/`WS_URL`; no service port or `/internal` in `frontend/app` or `frontend/components`.
- **Navbar links**: every link in `components/{reham,retaj,zain,ziad}/nav-links.ts` resolves to an existing page
  (`/track/search` is handled by `/track/[trackingNo]`). *Update:* Abdelrahman's links (Products, Categories, Inventory)
  and the 11 in-page links to `/products` and `/products/<id>` now resolve (B-3 fixed on the branch).
- **Base files**: `main.ts`, `src/common/**`, `src/health/**` are identical across all 11 services (normalised diff) ✅.

## 5. Security and hygiene (Step 4)

- ✅ No `.env` tracked (`git ls-files`); `.gitignore` covers `.env`, `.env.*` (except `.env.example`), `node_modules/`, `dist/`, `.next/`.
- ✅ No Atlas URI with a password in the tree or in `git log -p --all`; every `.env.example` uses `<password>`.
- ✅ No JWT strings committed. ⚠️ `ADMIN_PASSWORD=Admin12345` committed in the base commit `a414b8e` (see 3.1, MAJOR).
- ✅ All services require `JWT_SECRET` and `INTERNAL_API_KEY` in `config/env.validation.ts` (same names everywhere).
- ✅ Admin routes use `JwtAuthGuard` + `RolesGuard` (payment webhooks admin, shipping list/status, chat assign).
  Internal routes use `InternalApiKeyGuard` with `timingSafeEqual` + length check in every service.
- ✅ Ownership: cart/wishlist/notifications use `user.sub`; orders `OrderOwnerGuard`; payments `PaymentOwnerGuard`
  (confirm owner-only); reviews `ReviewOwnerGuard`; shipments `findOneFor`; chat `getOne` access check (also on WS join).
- ✅ Webhook signature verified on raw bytes with `timingSafeEqual` (`order-service/.../webhook-signature.guard.ts:353-357`).

## 6. Deployment readiness (Step 5)

- ✅ Every service: `start:prod` = `node dist/main`; build produced `dist/main.js`; port from `process.env.PORT`; `/health` present.
- ✅ No hard-coded localhost URLs outside `.env.example` (only defaults for `CORS_ORIGIN` in chat).
- ✅ Every env var read in code is listed in its `.env.example` (scripted check, all 11 services).
- ❌ `docs/deployment.md` lists no env var names and no URLs (see 3.1).
- CORS: services are only called through the gateway (gateway `CORS_ORIGIN`), except Socket.IO, which also checks chat's `CORS_ORIGIN` (T-1).
- Long-lived connections: SSE heartbeat 15 s ✅; Socket.IO built-in ping ✅; gateway proxy timeout 60 s ✅; long polling answers after `LONG_POLL_TIMEOUT_MS` = 25 s ✅ (*Update*).
- Render cold starts: 5 s client timeouts → 502 on the first call to a sleeping service. Before every demo open `<gateway>/health/all` (already in `docs/deployment.md`).

---

## 7. Prioritised to-do list (5 days)

| # | Sev. | Owner | Task |
|---|---|---|---|
| 1 | BLOCKER | Abdelrahman | Commit the gateway fix and the feature branch (steps below), open a PR to `develop`, merge — closes B-1…B-6. |
| 2 | MAJOR | Abdelrahman | Run catalog + inventory against Atlas, `npm run seed` (catalog first, then inventory), full browser flow: product → cart → checkout → pay → stock decremented. |
| 3 | ✅ done | Abdelrahman | *(on the branch: catalog, inventory, pages, WishlistButton, long polling, tests, docs — old items 3–5 and 11)* |
| 6 | MAJOR | Reham (+Abdelrahman to confirm) | R-1: stop releasing stock on `payment.failed`; release on cancel instead. |
| 6b | MAJOR | Reham + Retaj | R-2/T-2: same phone rule for checkout and C11 (paid orders with a spaced phone never get a shipment). |
| 6c | MAJOR | Retaj | No admin page for shipments: `GET /shipments` and `PATCH /shipments/:id/status` have no UI, so parcels can only move forward via `requests.http`. Add `app/(retaj)/admin/shipments` (CSR, admin) + nav link. |
| 6d | MINOR | Zain | `PATCH /notifications/:id/read` has no UI (only "Mark all read"); mark one as read on click. |
| 7 | MAJOR | Zain | Z-1: `Cache-Control: no-store` on notification list/unread-count. |
| 8 | MAJOR | Abdelrahman | `docs/deployment.md`: env var names per service + cross-service values; replace committed `ADMIN_PASSWORD`. |
| 9 | MAJOR | Everyone | Integration day: point every `*_SERVICE_URL` at real services, run all `### Contract tests`, then full checkout flow. |
| 10 | MAJOR | Everyone | Deploy on Render/Vercel (Retaj: chat `CORS_ORIGIN` = Vercel URL; Reham: `ORDER_WEBHOOK_URL`, `WEBHOOK_MAX_ATTEMPTS=7`); fill section 9 URLs. |
| 11 | MINOR | Abdelrahman | Add the "two parallel reservations for the last unit" request to inventory `requests.http`. |
| 12 | MAJOR | Everyone | Take screenshots from the live system (all `screenshots/<name>/` folders are empty), export docs to PDF. |
| 13 | MINOR | Reham, Ziad, Zain | Unit test for each `LoggingInterceptor`. |
| 14 | MINOR | Ziad, Zain | Put `// Rendering:` comment above `'use client'`; add missing pages to nav-links. |
| 15 | MINOR | Abdelrahman | Align `docs/contracts/README.md` C1/C2 callers; add `estimatedDelivery` + `path` to mock responses. |
| 16 | MINOR | Zain | ObjectId pipe on cart `:productId`. |
| 17 | MINOR | Retaj | Mention `{items, limit}` cursor paging of chat messages in the doc. |
