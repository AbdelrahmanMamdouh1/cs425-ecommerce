# Ziad Walid — Individual Documentation

**CS425 Service-Oriented Computing — E-commerce team project**
**My part:** Review & Rating Service · Wishlist Service · Real-time feature with Server-Sent Events (SSE) · 4 Next.js pages

---

## 1. Overview

I implemented two NestJS microservices. Each one has its own MongoDB database and calls Abdelrahman's Catalog service only through its HTTP API.

### Review & Rating Service (`services/review-service`, port 4040, database `review_db`)

**Purpose.** Customers rate products from 1 to 5 stars and write a title and a comment. The service:
- lists the reviews of a product;
- calculates each product's average rating and star distribution;
- ranks the top-rated products;
- streams new and deleted reviews live to every open product page (SSE).

**Main business rules:**
- **Who can post:** only logged-in users. `userId` and `userName` come from the JWT (`sub`, `name`), never from the body. Sending them in the body gives 400.
- **Product must exist:** checked with Catalog C1. Unknown → 404 "Product not found"; Catalog down → 502.
- **One review per user per product:** a unique MongoDB index on `{productId, userId}`. Error 11000 becomes 409 "You already reviewed this product".
- **Validation:** `rating` is an integer 1–5, `title` 3–80 characters, `comment` 10–1000 characters.
- **Deleting:** only the author or an admin can delete a review (`ReviewOwnerGuard`); anyone else → 403.
- **Summary:** computed with an aggregation on every request, never stored. Average is rounded to 1 decimal (0 when there are no reviews); also count and distribution.
- **Top-rated:** products with at least `minReviews` reviews, sorted by average, then count. Names come from ONE Catalog batch call (C2).
- **Live events:** every create and delete publishes an SSE event to the viewers of that product.

### Wishlist Service (`services/wishlist-service`, port 4041, database `wishlist_db`)

**Purpose.** Each customer has one "save for later" list of product ids. They can add, remove, check one product (for the heart icon) and list it with product details.

**Main business rules:**
- **One wishlist per user** (`userId` unique). No wishlist yet → empty list, never 404.
- **Adding:** the product must exist (C1). Adding is **idempotent**: always 200, and a product is never stored twice. I use one atomic MongoDB update, so even parallel requests cannot create a duplicate.
- **Limit:** maximum 50 items → 400 "Wishlist is full (50 items)".
- **Listing:** adds name, price, image and isActive with ONE batch call (C2). If Catalog is down, the list is still returned with `"catalogAvailable": false` (graceful degradation).
- **Reading by id:** `GET /wishlist/users/:userId` works for the owner or an admin (`WishlistOwnerGuard`); anyone else → 403.

---

## 2. Architecture diagram

```mermaid
flowchart TB
    FE["Next.js frontend (Vercel)<br/>/wishlist CSR · /account/reviews SSR<br/>/review-guidelines SSG · /top-rated ISR<br/>LiveReviews (EventSource)"]
    GW["API Gateway :4000<br/>/api/reviews/* · /api/wishlist/*<br/>(streams SSE without buffering)"]
    RS["Review & Rating Service :4040<br/>REST + SSE (@Sse)"]
    WS["Wishlist Service :4041<br/>REST"]
    RDB[("review_db<br/>reviews")]
    WDB[("wishlist_db<br/>wishlists")]
    CAT["Catalog Service :4010<br/>(Abdelrahman)"]

    FE -- "HTTPS + JWT" --> GW
    FE -. "EventSource /api/reviews/stream/:productId" .-> GW
    GW --> RS
    GW --> WS
    RS --- RDB
    WS --- WDB
    RS -- "C1 GET /products/:id (product exists?)<br/>C2 POST /internal/products/batch (names)" --> CAT
    WS -- "C1 GET /products/:id<br/>C2 POST /internal/products/batch (details)" --> CAT
```

Each service owns its database: `review_db` holds only reviews and `wishlist_db` holds only wishlists. Product data always comes from Catalog's API, never from Catalog's database.

---

## 3. API endpoints

Through the gateway: `http://localhost:4000/api` + path. Directly: `http://localhost:4040` (review) and `http://localhost:4041` (wishlist).
JWT means the header `Authorization: Bearer <token>`. Errors use the team format `{statusCode, error, message, path, timestamp}`.

### 3.1 Review & Rating Service

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/reviews/product/:productId?page=1&limit=10&rating=5` | Public | Reviews of a product, newest first, optional star filter |
| GET | `/reviews/product/:productId/summary` | Public | Average, count, distribution |
| GET | `/reviews/stream/:productId` | Public | **SSE stream** of review events |
| POST | `/reviews` | JWT | Create a review |
| DELETE | `/reviews/:id` | JWT + author/admin | Delete a review |
| GET | `/reviews/mine` | JWT | My reviews (SSR page) |
| GET | `/reviews/top-rated?limit=10&minReviews=1` | Public | Top-rated products (ISR page) |
| GET | `/reviews/guidelines` | Public | Review rules and star scale (SSG page) |

**POST /reviews** — errors: 400 (validation), 401, 404 (product), 409 (already reviewed), 502 (Catalog down)
```http
POST http://localhost:4000/api/reviews
Authorization: Bearer {{token}}
Content-Type: application/json

{ "productId": "665e0a1b2c3d4e5f6a7b8c9d", "rating": 5, "title": "Great quality",
  "comment": "Fabric is soft and the size is right." }
```
```json
201 { "productId": "665e0a1b2c3d4e5f6a7b8c9d", "userId": "665f1c2a3b4c5d6e7f800001", "userName": "Alice",
      "rating": 5, "title": "Great quality", "comment": "Fabric is soft and the size is right.",
      "createdAt": "2026-12-19T15:33:12.113Z", "updatedAt": "2026-12-19T15:33:12.113Z", "id": "6b26a3b8fcd374acb39edd0a" }
```

**GET /reviews/product/:productId** → `{ "items": [ …reviews… ], "total": 3, "page": 1, "limit": 10 }`.
`?rating=7` → 400 "rating must be an integer between 1 and 5" (from `ParseRatingPipe`).

**GET /reviews/product/:productId/summary**
```json
200 { "productId": "665e0a1b2c3d4e5f6a7b8c9d", "average": 4.3, "count": 3,
      "distribution": { "1": 0, "2": 0, "3": 0, "4": 2, "5": 1 } }
```

**DELETE /reviews/:id** → 204. Errors: 400 (bad id), 401, 403 "You can only delete your own review", 404 "Review not found".

**GET /reviews/mine** → `[ …my reviews, newest first… ]`

**GET /reviews/top-rated?limit=10&minReviews=1**
```json
200 [ { "productId": "665e0a1b2c3d4e5f6a7b8c9d", "name": "Blue T-Shirt",
        "image": "https://picsum.photos/seed/blue-t-shirt/600", "average": 4.3, "count": 3 },
      { "productId": "665e0a1b2c3d4e5f6a7b8c9e", "name": "Wireless Headphones",
        "image": "https://picsum.photos/seed/wireless-headphones/600", "average": 2, "count": 1 } ]
```

**GET /reviews/guidelines** → `{ "rules": ["Be honest and specific: …", …5 rules], "stars": { "1": "Very poor", "2": "Poor", "3": "Average", "4": "Good", "5": "Excellent" } }`

**GET /reviews/stream/:productId** (`Content-Type: text/event-stream`, `X-Accel-Buffering: no`)
```text
event: review.created
id: 1
data: {"review":{"id":"6b26a3fd…","productId":"665e0a1b2c3d4e5f6a7b8c9e","userName":"Carol","rating":5,"title":"Superb sound","comment":"Clear highs, deep bass, comfy.","createdAt":"2026-12-19T15:34:21.987Z"},"summary":{"productId":"665e0a1b2c3d4e5f6a7b8c9e","average":3.5,"count":2,"distribution":{"1":0,"2":1,"3":0,"4":0,"5":1}}}

event: ping
id: 2
data: {"t":"2026-12-19T15:34:36.000Z"}
```

### 3.2 Wishlist Service

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/wishlist` | JWT | My wishlist with product details |
| POST | `/wishlist/items` | JWT | Add a product (idempotent, 200) |
| DELETE | `/wishlist/items/:productId` | JWT | Remove a product |
| GET | `/wishlist/contains/:productId` | JWT | `{inWishlist}` for the heart icon |
| GET | `/wishlist/users/:userId` | JWT + owner/admin | A user's wishlist by id (guard demo) |

**POST /wishlist/items** (`@HttpCode(200)`), body `{ "productId": "665e0a1b2c3d4e5f6a7b8c9d" }`
```json
200 { "userId": "665f1c2a3b4c5d6e7f800001", "count": 1, "catalogAvailable": true,
      "items": [ { "productId": "665e0a1b2c3d4e5f6a7b8c9d", "addedAt": "2026-12-19T15:33:16.610Z",
                   "name": "Blue T-Shirt", "price": 249.99,
                   "image": "https://picsum.photos/seed/blue-t-shirt/600", "isActive": true } ] }
```
Errors: 400 (invalid id, list full), 401, 404 "Product not found", 502 (Catalog down while adding).

**GET /wishlist** returns the same shape. When Catalog is down it still answers 200:
```json
{ "userId": "665f1c2a3b4c5d6e7f800002", "count": 1, "catalogAvailable": false,
  "items": [ { "productId": "665e0a1b2c3d4e5f6a7b8c9e", "addedAt": "2026-12-19T15:33:16.652Z" } ] }
```

**DELETE /wishlist/items/:productId** → the updated wishlist, or 404 "Product not in wishlist".
**GET /wishlist/contains/:productId** → `{ "inWishlist": true }`.
**GET /wishlist/users/:userId** → the wishlist, or 403 "You can only view your own wishlist".

---

## 4. Database schemas

### `review_db.reviews` (`src/reviews/schemas/review.schema.ts`)

| Field | Type | Rules |
|---|---|---|
| `productId` | string | required (Catalog product id) |
| `userId` | string | required (from JWT `sub`) |
| `userName` | string | required (from JWT `name`) |
| `rating` | number | required, integer 1–5 |
| `title` | string | required, 3–80 chars, trimmed |
| `comment` | string | required, 10–1000 chars, trimmed |
| `createdAt` / `updatedAt` | Date | automatic (`timestamps: true`) |

Indexes:
- `{productId: 1, userId: 1}` **unique**: one review per user per product;
- `{productId: 1, createdAt: -1}`: a product's reviews, newest first;
- `{userId: 1}`: "my reviews".

### `wishlist_db.wishlists` (`src/wishlist/schemas/wishlist.schema.ts`)

| Field | Type | Rules |
|---|---|---|
| `userId` | string | required, **unique** (one wishlist per user) |
| `items` | `[{ productId: string, addedAt: Date }]` | sub-documents without `_id`; default `[]`; max 50 (enforced in the update) |
| `createdAt` / `updatedAt` | Date | automatic |

Only product ids are stored. Name, price and image always come fresh from Catalog, so they can never be out of date.

---

## 5. Real-time feature: live reviews with Server-Sent Events

**What it does.** While a product page is open, the "● Live" panel lists the reviews. When anyone posts or deletes a review for that product, every open page updates the list and the average instantly, without refreshing.

**Why SSE (compared with the other four lab methods):**
- The data flows **one way**, server → browser, which is exactly what SSE is for.
- It is a normal HTTP response that stays open (`text/event-stream`), so it goes through the gateway like any other request. The gateway forwards it without buffering.
- The browser's built-in `EventSource` **reconnects automatically**, and NestJS supports SSE directly with `@Sse()` and an RxJS `Observable`.
- **WebSockets** would add a second protocol and two-way state that we don't need.
- **Short/long polling** would send repeated requests and add delay.
- **Webhooks** are server-to-server, not server-to-browser.
- Limits: text only, one direction, and browsers limit open connections per domain over HTTP/1.1.

**Event flow:**
1. The product page renders `<LiveReviews productId=… />` (`frontend/components/ziad/LiveReviews.tsx`). It loads the first page of reviews and the summary with `clientFetch`.
2. It then opens `new EventSource(API_URL + '/reviews/stream/' + productId)`. The gateway forwards it to `@Sse('stream/:productId')` in `ReviewsController`.
3. That route returns `ReviewEventsService.stream(productId)`, which merges two Observables:
   - the RxJS `Subject`, **filtered by productId**;
   - an `interval` that sends `ping` every `SSE_HEARTBEAT_MS` (15 s).
4. User B posts a review. `ReviewsService.create()` saves it, computes the new summary and calls `reviewEvents.emit({productId, type: 'review.created', data: {review, summary}})`.
5. Every open stream for that product receives `event: review.created`. The component adds the review to the top (ignoring duplicate ids) and replaces the average, count and bars. Deleting sends `review.deleted` with `{reviewId, summary}`.
6. If the connection drops, `EventSource` reconnects by itself. Meanwhile the badge shows "Reconnecting…" (`readyState === CONNECTING`).

| Event | Sent when | `data` |
|---|---|---|
| `review.created` | a review is saved | `{review: {id, productId, userName, rating, title, comment, createdAt}, summary: {productId, average, count, distribution}}` |
| `review.deleted` | a review is deleted | `{reviewId, summary}` |
| `ping` | every `SSE_HEARTBEAT_MS` (15 s) | `{t: ISO time}`, keeps the connection open through proxies |

The form does **not** add the new review locally after POST. It arrives through SSE like for every other viewer, which proves the real-time path works.

**Limitation (discussion answer).** The `Subject` lives in the memory of one service instance. That is fine for one instance on the hosting platform. With several instances, viewers on instance 2 would miss events from instance 1, so events would go through Redis pub/sub or a message broker.

**How to test:**
1. Terminal: `curl -N http://localhost:4000/api/reviews/stream/665e0a1b2c3d4e5f6a7b8c9d` and leave it open. A `ping` arrives every 15 s.
2. Send "Create a review" from `services/review-service/requests.http`. The terminal prints `event: review.created` immediately (measured locally: 28 ms).
3. Browser: open the same product page in two windows, one logged in as another user. Post from one window; the other updates instantly.
4. DevTools → Network → the `stream` request → **EventStream** tab shows every event.
5. Stop review-service: the badge shows "Reconnecting…". Start it again and it reconnects by itself.

![SSE in two windows](screenshots/ziad/sse-two-windows.png)

---

## 6. Next.js pages

| URL | File | Method | Reason |
|---|---|---|---|
| `/wishlist` | `frontend/app/(ziad)/wishlist/page.tsx` | **CSR** (`'use client'`, `clientFetch` in `useEffect`) | Private and interactive (remove buttons), no SEO value |
| `/account/reviews` | `frontend/app/(ziad)/account/reviews/page.tsx` | **SSR** (`dynamic = 'force-dynamic'`, `requireUser()`, `serverFetch('/reviews/mine')`) | Personal and must be current on every visit; rendered per request with the user's cookie |
| `/review-guidelines` | `frontend/app/(ziad)/review-guidelines/page.tsx` | **SSG** (`dynamic = 'force-static'`, `fetch(..., { cache: 'force-cache' })`) | Changes only when the code changes; built once, fastest to serve |
| `/top-rated` | `frontend/app/(ziad)/top-rated/page.tsx` | **ISR** (`revalidate = 300`) | Public and the same for everyone, changes slowly; static speed, refreshed every 5 minutes without a redeploy |

**Components** in `frontend/components/ziad/`:
- `LiveReviews.tsx`: SSE, used on Abdelrahman's ISR product page.
- `ReviewForm.tsx`.
- `StarRating.tsx`.
- `WishlistButton.tsx`: heart toggle that Abdelrahman can add to the product page.
- `DeleteReviewButton.tsx`.
- `types.ts`.
- `nav-links.ts`: Wishlist, Top rated.

The SSG and ISR pages wrap the fetch in try/catch and show an empty state, so a sleeping backend never breaks the build.

`npm run build` route table (my routes):
```text
├ ƒ /account/reviews                     1.48 kB         108 kB
├ ○ /review-guidelines                     127 B         103 kB
├ ○ /top-rated                             168 B         106 kB          5m      1y
└ ○ /wishlist                             2.3 kB         109 kB
```

---

## 7. NestJS components

### Review & Rating Service

| Component | Class | File |
|---|---|---|
| Module | `ReviewsModule` | `services/review-service/src/reviews/reviews.module.ts` |
| Controller (incl. `@Sse`) | `ReviewsController` | `services/review-service/src/reviews/reviews.controller.ts` |
| Service | `ReviewsService` | `services/review-service/src/reviews/reviews.service.ts` |
| Service (SSE Subject) | `ReviewEventsService` | `services/review-service/src/reviews/review-events.service.ts` |
| Service (HTTP client) | `CatalogClient` | `services/review-service/src/reviews/clients/catalog.client.ts` |
| DTO | `CreateReviewDto` | `services/review-service/src/reviews/dto/create-review.dto.ts` |
| DTO | `ReviewQueryDto` | `services/review-service/src/reviews/dto/review-query.dto.ts` |
| DTO | `TopRatedQueryDto` | `services/review-service/src/reviews/dto/top-rated-query.dto.ts` |
| Custom pipe | `ParseRatingPipe` | `services/review-service/src/reviews/pipes/parse-rating.pipe.ts` |
| Custom pipe | `ParseObjectIdPipe` | `services/review-service/src/reviews/pipes/parse-object-id.pipe.ts` |
| Custom interceptor | `LoggingInterceptor` | `services/review-service/src/reviews/interceptors/logging.interceptor.ts` |
| Custom guard | `ReviewOwnerGuard` | `services/review-service/src/reviews/guards/review-owner.guard.ts` |
| Base guard / pipe | `JwtAuthGuard`, global `ValidationPipe` | `src/common/auth/jwt-auth.guard.ts`, `src/main.ts` |
| Schema | `Review` | `services/review-service/src/reviews/schemas/review.schema.ts` |
| Constant | `REVIEW_GUIDELINES` | `services/review-service/src/reviews/constants/review-guidelines.ts` |

### Wishlist Service

| Component | Class | File |
|---|---|---|
| Module | `WishlistModule` | `services/wishlist-service/src/wishlist/wishlist.module.ts` |
| Controller | `WishlistController` | `services/wishlist-service/src/wishlist/wishlist.controller.ts` |
| Service | `WishlistService` | `services/wishlist-service/src/wishlist/wishlist.service.ts` |
| Service (HTTP client) | `CatalogClient` | `services/wishlist-service/src/wishlist/clients/catalog.client.ts` |
| DTO | `AddWishlistItemDto` | `services/wishlist-service/src/wishlist/dto/add-wishlist-item.dto.ts` |
| Custom pipe | `ParseObjectIdPipe` | `services/wishlist-service/src/wishlist/pipes/parse-object-id.pipe.ts` |
| Custom interceptor | `TimingInterceptor` (`X-Response-Time`) | `services/wishlist-service/src/wishlist/interceptors/timing.interceptor.ts` |
| Custom guard | `WishlistOwnerGuard` | `services/wishlist-service/src/wishlist/guards/wishlist-owner.guard.ts` |
| Base guard / pipe | `JwtAuthGuard`, global `ValidationPipe` | `src/common/auth/jwt-auth.guard.ts`, `src/main.ts` |
| Schema | `Wishlist`, `WishlistItem` | `services/wishlist-service/src/wishlist/schemas/wishlist.schema.ts` |

---

## 8. Integration with teammates' services

I **call** Abdelrahman's Catalog service. No other service calls mine: the frontend reaches them through the gateway.

| Caller | Contract | Request | Used for | On failure |
|---|---|---|---|---|
| review-service | **C1** `GET {CATALOG_SERVICE_URL}/products/:id` | none | `POST /reviews`: the product must exist | 404 → 404 "Product not found"; timeout (5 s), connection error or 5xx → 502 "Catalog service unavailable"; nothing is saved |
| review-service | **C2** `POST {CATALOG_SERVICE_URL}/internal/products/batch` + `x-internal-api-key` | `{ "ids": [...] }` | `GET /reviews/top-rated`: names and images, ONE call | 502 "Catalog service unavailable"; products Catalog no longer knows are skipped |
| wishlist-service | **C1** `GET /products/:id` | none | `POST /wishlist/items` | 404 / 502 as above; nothing is added |
| wishlist-service | **C2** `POST /internal/products/batch` + key | `{ "ids": [...] }` | every list response: name, price, image, isActive, ONE call | **graceful degradation**: 200 with ids and dates only and `"catalogAvailable": false` |

Each service has its **own** `CatalogClient`, because services never share code. Both use `HttpService` from `@nestjs/axios` with `timeout: 5000` and read the URL from `CATALOG_SERVICE_URL`. During development that URL points at the mock server (`http://localhost:4999`); on integration day only the URL changes. Reading reviews and summaries never needs Catalog, so they keep working when Catalog is down.

---

## 9. Deployment

Everything is deployed and reachable online. Users open **one link**, the website; the website talks only to the API Gateway, and the gateway forwards each request to the right service.

| Component | Platform | Live URL |
|---|---|---|
| **Review & Rating Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-review.onrender.com — health: https://cs425am-review.onrender.com/health |
| **Wishlist Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-wishlist.onrender.com — health: https://cs425am-wishlist.onrender.com/health |
| Frontend (shared) | Vercel | https://cs425am-shop.vercel.app |
| API Gateway (shared) | Render | https://cs425am-gateway.onrender.com — all services: https://cs425am-gateway.onrender.com/health/all |
| Auth Service (shared) | Render | https://cs425am-auth.onrender.com |
| Databases | MongoDB Atlas, cluster `cs425-cluster` (login `ziad`) | `review_db`, `wishlist_db` |

**How it is deployed.** The repository root contains `render.yaml` (a Render *Blueprint*). It creates all services in one step from the `main` branch, and every merge into `main` redeploys automatically (Vercel does the same for the frontend). Settings for my services:

| Setting | Review & Rating Service | Wishlist Service |
|---|---|---|
| Root Directory | `services/review-service` | `services/wishlist-service` |
| Build Command | `npm ci --include=dev && npm run build` | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:prod` | `npm run start:prod` |
| Health Check Path | `/health` | `/health` |

`--include=dev` is needed because `NODE_ENV=production` would otherwise skip the Nest CLI that the build uses. `PORT` is not set: Render provides it.

**Environment variable names** (values are never committed):

- **Review & Rating Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `CATALOG_SERVICE_URL`, `SSE_HEARTBEAT_MS`
- **Wishlist Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `CATALOG_SERVICE_URL`
- **Frontend (Vercel)**: `NEXT_PUBLIC_API_URL`, `API_URL`, `NEXT_PUBLIC_WS_URL`

`JWT_SECRET`, `INTERNAL_API_KEY` and `PAYMENT_WEBHOOK_SECRET` are generated once by Render in the shared environment group `cs425-shared`, so every service gets the same value and nobody has to type or share them. `MONGODB_URI` was entered privately in the Render dashboard. The `*_SERVICE_URL` values are the public Render URLs above.

**SSE on the hosting platform:** a `ping` every 15 s (`SSE_HEARTBEAT_MS`) keeps proxies from closing idle streams, and the gateway sets `X-Accel-Buffering: no` and `Cache-Control: no-cache` on `text/event-stream` responses, so events are not buffered. A free instance sleeps after 15 minutes; the first request wakes it (about a minute).

> Free Render services sleep after 15 minutes without traffic. Before a demo, open the gateway `/health/all` link and wait about a minute until every service shows `"up"`.

Live health checks (screenshots from the deployed services):

![health-review](screenshots/ziad/health-review.png)
![health-wishlist](screenshots/ziad/health-wishlist.png)

---

## 10. How to run and test locally

```bash
# 1. Secrets (never commit .env): creates both .env files with your Atlas password
npm run db:password -- ziad          # from the repository root
#    then set JWT_SECRET and INTERNAL_API_KEY in both .env files (values from Abdelrahman)

# 2. Mock server for Catalog (or the real catalog-service)
cd mocks && npm install && npm start  # http://localhost:4999

# 3. My services (two terminals)
cd services/review-service   && npm install && npm run start:dev   # http://localhost:4040/health
cd services/wishlist-service && npm install && npm run start:dev   # http://localhost:4041/health

# 4. Auth + gateway (to get a token and test through /api)
cd services/auth-service && npm install && npm run start:dev
cd gateway && npm install && npm run start:dev

# 5. Frontend
cd frontend && npm install && npm run dev                           # http://localhost:3000

# Tests
cd services/review-service   && npm test    # 6 suites, 48 tests
cd services/wishlist-service && npm test    # 4 suites, 23 tests
cd frontend && npm run build                # route table: ƒ / ○ / revalidate 5m
```

**`.env` names to fill:** `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `CATALOG_SERVICE_URL` (both services); `SSE_HEARTBEAT_MS` (review-service, default 15000).

**Manual tests:** `services/review-service/requests.http` and `services/wishlist-service/requests.http` contain:
- one request per endpoint;
- the requests that must fail, labelled `### expect 400 / 401 / 403 / 404 / 409`;
- a "Contract tests" section that calls C1 and C2 directly.
To test Catalog being down, start the mock with `MOCK_FAIL=catalog`:
- `GET /wishlist` still returns 200 with `catalogAvailable: false`;
- `POST /reviews`, `POST /wishlist/items` and `GET /reviews/top-rated` return 502.

**Screenshots** (put them in `docs/individual/screenshots/ziad/`):

![health review](screenshots/ziad/health-review.png)
![health wishlist](screenshots/ziad/health-wishlist.png)
![create review](screenshots/ziad/post-review-201.png)
![duplicate review 409](screenshots/ziad/post-review-409.png)
![summary](screenshots/ziad/summary.png)
![wishlist add](screenshots/ziad/wishlist-add.png)
![wishlist catalog down](screenshots/ziad/wishlist-catalog-down.png)
![SSE curl](screenshots/ziad/sse-curl.png)
![SSE two windows](screenshots/ziad/sse-two-windows.png)
![page wishlist](screenshots/ziad/page-wishlist.png)
![page my reviews](screenshots/ziad/page-account-reviews.png)
![page guidelines](screenshots/ziad/page-review-guidelines.png)
![page top rated](screenshots/ziad/page-top-rated.png)
![build output](screenshots/ziad/frontend-build.png)
![atlas collections](screenshots/ziad/atlas-collections.png)

---

## TODO before submission

- Take the remaining screenshots from the **live** site (they need a logged-in user): `sse-two-windows.png`, `post-review-201.png`, `post-review-409.png`, `summary.png`, `wishlist-add.png`, `wishlist-catalog-down.png` (local, with the mock), `sse-curl.png`, `page-wishlist.png`, `page-account-reviews.png`, `frontend-build.png`, `atlas-collections.png`.
- Export this file to PDF for submission.
