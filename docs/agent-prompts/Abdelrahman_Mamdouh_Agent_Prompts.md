# Agent prompts — Abdelrahman Mamdouh — Individual Tasks

Paste each prompt into your AI coding agent, in order. Rules and explanations are in your Tasks PDF, section K.

## Prompt 0 — Context (paste first in every new agent session)

```text
You are helping me, Abdelrahman Mamdouh (team leader), implement MY part of a CS425
Service-Oriented Computing team project: an e-commerce system with NestJS microservices,
an API Gateway, an Auth service and a Next.js frontend, in a monorepo.

Before doing anything, read these files and summarise them back to me in 10 lines:
  README.md, AGENTS.md, docs/contracts/ (all files),
  services/catalog-service/ and services/inventory-service/ (the base template),
  frontend/lib/ (api.ts, server-api.ts, auth.ts, server-auth.ts).

MY WORK (only this):
  1. services/catalog-service  — Catalog Service (port 4010, database catalog_db)
  2. services/inventory-service  — Inventory Service (port 4011, database inventory_db)
  3. Real-time feature using HTTP long polling (details in a later prompt)
  4. Next.js pages in frontend/app/(abdelrahman)/ and components in frontend/components/abdelrahman/
  5. My documentation in docs/individual/

HARD RULES — follow them in every step:
  - Only create/modify files inside: services/catalog-service/, services/inventory-service/,
    frontend/app/(abdelrahman)/, frontend/components/abdelrahman/, docs/individual/.
    Exceptions allowed: in each of my services you MAY edit src/app.module.ts (to import my
    modules), src/config/env.validation.ts, .env.example, requests.http, package.json (deps).
  - NEVER modify: main.ts, src/common/**, src/health/**, tsconfig.json, nest-cli.json,
    gateway/, services/auth-service/, other students' services, frontend/app/layout.tsx,
    frontend/lib/**, frontend/components/shared/**. If you think one must change, STOP and
    tell me what and why so I can ask the team leader.
  - Do NOT run git commit, git push, git merge or git rebase. I commit myself.
  - Do NOT invent endpoints of other services. Only use the internal contracts listed in
    docs/contracts/. My contracts:
      I call C2 and C12; I provide C1, C2, C5, C6 and C7.
    Use the *_SERVICE_URL env vars and send the header x-internal-api-key on every
    /internal/* call. During development those URLs point at the shared mock server
    (mocks/, http://localhost:4999). Never write mock-specific code: only URLs change
    when we switch to the real services on integration day.
  - Every service must have its OWN MongoDB database via MONGODB_URI (@nestjs/mongoose).
  - Every service must contain, written by us, ALL of: module, controller, service (provider),
    DTOs with class-validator, at least one CUSTOM pipe, one CUSTOM interceptor and one
    CUSTOM guard (in addition to the base JwtAuthGuard). Put them in the feature folder.
  - Conventions: TypeScript strict, kebab-case file names (cart-item.dto.ts), Nest
    exceptions for errors, responses are plain JSON, lists are {items,total,page,limit},
    expose "id" instead of "_id".
  - Ask before adding any npm dependency that is not already in package.json.
  - After each step: run `npm run build` (and `npm test` when tests exist) inside the service
    folder, fix all errors, then give me (a) the list of changed files, (b) how to test with
    requests.http, (c) a suggested commit message in Conventional Commits format.
  - Explain your code simply; I must be able to explain every line in my discussion.
  - This prompt series covers my two GRADED services only. Shared code (gateway, auth,
    frontend shell) is handled separately — do not touch it in this session.

Reply only with your summary and "Ready for Prompt 1". Do not write code yet.
```

## Prompt 1 — Catalog Service

```text
Implement services/catalog-service (port 4010, db catalog_db) with modules src/categories and
src/products, plus src/shared-in-service/ for my custom guard/pipe/interceptor/utils.
SCHEMAS (timestamps, expose id): Category {name unique, slug unique, description};
Product {name, slug unique, description, price, categoryId (ObjectId ref Category), images[],
isActive default true}; indexes text(name, description), {categoryId:1,isActive:1}, {price:1}.
utils/slugify.ts (lowercase, ascii, hyphens) + unique slug helper (-2, -3 … up to 20 tries).
DTOs: CreateCategoryDto; CreateProductDto (name @Length(2,120), description @MaxLength(2000),
price @IsNumber({maxDecimalPlaces:2}) @Min(0), categoryId @IsMongoId, images @IsArray
@ArrayMaxSize(5) @IsUrl({}, {each:true}) optional); UpdateProductDto = PartialType;
QueryProductsDto (search?, category? slug, minPrice?, maxPrice?, sort newest|price_asc|
price_desc default newest, page, limit<=50 default 12); BatchIdsDto (ids @ArrayMaxSize(100)
@IsMongoId({each:true})).
CUSTOM: guards/roles.guard.ts + roles.decorator.ts; guards/internal-api-key.guard.ts
(timingSafeEqual, 401); pipes/parse-object-id.pipe.ts; interceptors/cache-control.interceptor.ts
(sets 'Cache-Control: public, max-age=30' on successful GET responses only).
ENDPOINTS: GET /categories (public), POST /categories (admin, 409 on duplicate name);
GET /products (public, active only, text search with score sort when search is given,
category slug -> id, price range, pagination -> {items,total,page,limit});
GET /products/:id (public, ParseObjectIdPipe, returns inactive too, 404);
POST/PATCH /products (admin, categoryId must exist else 400, regenerate slug on name change);
DELETE /products/:id (admin, soft delete, 204);
InternalProductsController POST /internal/products/batch (InternalApiKeyGuard) -> [{id,name,
price,image:images[0]??null,isActive}] skipping unknown ids.
Apply CacheControlInterceptor to public GET routes.
SEED: src/seed.ts runnable with `npm run seed` (ts-node or compiled): 4 categories (Men, Women,
Electronics, Home) and 12 realistic products with https://picsum.photos/seed/<slug>/600 images;
idempotent upsert by slug; prints the product ids.
requests.http, build, explain.
```

## Prompt 2 — Inventory Service (stock, reservations, low stock)

```text
Implement services/inventory-service (port 4011, db inventory_db): modules src/inventory and
src/reservations, custom blocks in src/common-custom/.
SCHEMAS: Stock {productId unique, quantity>=0, reserved>=0 default 0, lowStockThreshold
default 5, lowStockNotified default false, version default 0}, timestamps, index {updatedAt:-1};
Reservation {orderId unique, items[{productId, quantity}], status RESERVED|COMMITTED|RELEASED}.
DTOs: SetStockDto {quantity @IsInt @Min(0), lowStockThreshold? @IsInt @Min(0)};
CreateReservationDto {orderId @IsMongoId, items @ValidateNested @ArrayMinSize(1) of
{productId @IsMongoId, quantity @IsInt @Min(1)}}; ChangesQueryDto.
CUSTOM: pipes/parse-non-negative-int.pipe.ts; guards/roles.guard.ts (+decorator);
guards/internal-api-key.guard.ts; interceptors/logging.interceptor.ts.
CLIENTS: CatalogClient.batch(ids) (C2, internal key); NotificationClient.notify (C12,
fire-and-forget).
InventoryService: toView(stock) -> {productId, quantity, reserved, available, inStock, lowStock,
version}; get(productId) (no document -> zeros); setStock(productId, dto) (product must exist via
batch -> 404; quantity < reserved -> 409; upsert; $inc version); listAll(lowOnly) enriched with
names via ONE batch call; afterChange(stock) private hook: low-stock check (notify admin once
per crossing: audience 'admin', type 'LOW_STOCK', title 'Low stock', message with product
name/id and available, link '/admin/inventory'; reset flag when above threshold) and a clearly
marked call to stockWatch.notify (implemented in the next prompt; create a stub service now).
ReservationsService (all called from InternalReservationsController with InternalApiKeyGuard):
reserve(dto): existing reservation for orderId -> return it; for each item atomic
updateOne({productId, $expr:{$gte:[{$subtract:['$quantity','$reserved']}, qty]}},
{$inc:{reserved:qty, version:1}}); if modifiedCount===0 -> undo previous items ($inc reserved -qty,
version +1) and throw ConflictException({message:`Insufficient stock for product ${id}`,
productId}); save reservation RESERVED; call afterChange for each product.
commit(orderId): 404 unknown; COMMITTED -> return; RELEASED -> 409; else for each item $inc
{quantity:-qty, reserved:-qty, version:1}; status COMMITTED; afterChange.
release(orderId): 404; RELEASED or COMMITTED -> return as is; else $inc {reserved:-qty, version:1};
RELEASED; afterChange.
Controllers: InventoryController GET :productId (public), GET / (admin), PUT :productId (admin);
InternalReservationsController POST /internal/reservations (201), POST
/internal/reservations/:orderId/commit, POST .../release (200). LoggingInterceptor on both.
SEED src/seed.ts (`npm run seed`): GET ${CATALOG_SERVICE_URL}/products?limit=50 and upsert random
stock 5-40 for each product that has no stock yet.
Env CATALOG_SERVICE_URL, NOTIFICATION_SERVICE_URL, LONG_POLL_TIMEOUT_MS. requests.http including
a "two parallel reservations for the last unit" scenario. Build, explain.
```

## Prompt 3 — Integration check

```text
Verify the contracts I PROVIDE (C1, C2, C5, C6, C7) and CALL (C2 from inventory, C12) against
docs/contracts/ exactly: paths, headers, status codes, field names, the 409 body shape for C5.
Fix only my services. Add "### Contract tests" to both requests.http files. Then produce a
short markdown message for the team (I will paste it in our group chat) listing the merged
endpoints with one example request/response each, the seed command, and the local ports.
```

## Prompt 4 — Real-time feature: long polling (backend + frontend)

```text
Implement my graded real-time feature with HTTP LONG POLLING.
BACKEND (services/inventory-service/src/inventory/stock-watch.service.ts, replace the stub):
- Map<string, Set<Waiter>> for per-product waiters and a Set<Waiter> for global waiters;
  Waiter = {resolve, timer}.
- waitForProduct(productId, sinceVersion, timeoutMs, req): load stock; if version > since ->
  {changed:true, stock: view}; else return new Promise: register waiter, timer resolves
  {changed:false, version:sinceVersion} after timeoutMs (LONG_POLL_TIMEOUT_MS, default 25000),
  req.on('close') removes the waiter and clears the timer.
- waitForAny(sinceMs, timeoutMs, req): rows with updatedAt > since -> {changed:true, items,
  serverTime}; else wait on the global set; on wake re-query rows updatedAt > since.
- notify(productId, view): resolve and remove all waiters for that product (clear timers) and
  wake all global waiters.
- Log how many waiters exist (debug) so I can show cleanup works.
CONTROLLER (InventoryController, declare BEFORE ':productId'):
  GET changes?since= (admin, @Query('since', ParseNonNegativeIntPipe)) -> waitForAny;
  GET :productId/changes?sinceVersion= (public, @Query('sinceVersion', ParseNonNegativeIntPipe))
  -> waitForProduct. Use @Req() to pass the request for close handling. Set header
  Cache-Control: no-store on these responses.
Make InventoryService.afterChange call stockWatch.notify(productId, view).
FRONTEND (frontend/components/abdelrahman/):
- LiveStock.tsx ('use client', props {productId}): initial GET /inventory/:id, then a loop:
  GET /inventory/:id/changes?sinceVersion=v with AbortController (abort on unmount); on
  changed -> update; on {changed:false} -> immediately ask again; on error -> wait 3 s.
  Shows "In stock (18)", "Only 3 left", "Out of stock" and a small "live" dot.
- useInventoryFeed.ts for the admin dashboard using GET /inventory/changes?since=serverTime.
Top-of-file comments explaining why long polling and the flow. Then give me test steps
(three windows, DevTools pending request, curl).
```

## Prompt 5 — Frontend pages

```text
Create in frontend/app/(abdelrahman)/ (Tailwind, lib/ helpers, components in
components/abdelrahman/):
1. /categories — SSG: export const dynamic='force-static'; fetch ${API_URL}/categories with
   {cache:'force-cache'} in try/catch; grid of category cards linking to /products?category=slug.
2. /products — SSR: export const dynamic='force-dynamic'; read searchParams (search, category,
   minPrice, maxPrice, sort, page); await serverFetch('/products?...'); SearchBar (client
   component that updates the URL), ProductGrid, pagination links; empty state.
3. /products/[id] — ISR: export const revalidate=60; export const dynamicParams=true;
   generateStaticParams() fetches the first 12 products (try/catch -> []); fetch product by id
   (notFound() on 404); show images, name, price, description, category; render
   <LiveStock productId=…/> (mine) and <LiveReviews productId=…/> from
   components/ziad/LiveReviews (do NOT edit Ziad's file); "Add to cart" client button
   (components/abdelrahman/AddToCartButton.tsx) calling POST /cart/items {productId, quantity:1}
   with login redirect when needed; show "Page generated at <time>".
4. /admin/inventory — CSR: admin only; table from GET /inventory (name, quantity, reserved,
   available, LOW badge), inline "Set stock" form (PUT), live updates with useInventoryFeed
   (changed rows highlight for 2 s).
Each page begins with "Rendering: X — because ...". Update components/abdelrahman/nav-links.ts
(Products, Categories, Inventory for admins). npm run build in frontend and show my routes.
```

## Prompt 6 — Unit tests and request files

```text
Add tests and request examples for both of my services (catalog-service, inventory-service).

1. In each service create test/*.spec.ts unit tests with Jest for the service classes,
   mocking the Mongoose model (getModelToken) and any HttpService client. Minimum per
   service: one happy path per public endpoint method, plus these edge cases:
     Catalog: slug uniqueness -> 409; search/pagination; RolesGuard blocks customers (403);
     ParseObjectIdPipe -> 400; batch skips unknown ids. Inventory: reserve with insufficient
     stock -> 409 and nothing is reserved (all-or-nothing); commit/release are idempotent;
     version increments on every change; a waiting long-poll resolves when stock changes and
     returns {changed:false} after the timeout; low-stock notification is sent once when
     crossing the threshold and a Notification failure is ignored.
   Also test my custom pipe(s) and guard(s) directly (instantiate the class, call
   transform()/canActivate() with good and bad input).
2. Make sure `npm test` passes in both folders.
3. Complete requests.http in both services: one request per endpoint with realistic bodies,
   using variables @baseUrl, @token, @adminToken, @internalKey at the top. Include requests
   that SHOULD fail (validation error, 401, 403, 404) and label them "### expect 400" etc.
Do not change application behaviour in this step unless a test reveals a real bug — in that
case tell me about the bug first.
```

## Prompt 7 — Production readiness

```text
Prepare my two services for deployment on Render (free web service, Node) with MongoDB Atlas.
1. Check that both services: read every setting from env vars (no hard-coded URLs,
   secrets or ports), listen on process.env.PORT, have GET /health, and build with
   `npm ci && npm run build` and start with `npm run start:prod`.
2. Make sure .env.example in each service lists EVERY variable name my code reads, with
   placeholder values only (no real secrets).
3. Make teammate calls robust for Render cold starts: 5s timeout normally, and a clear
   502 error message naming the service that failed. Notification calls stay fire-and-forget.
   The long-poll endpoint must finish before 30 s (LONG_POLL_TIMEOUT_MS default 25000) so no
   proxy cuts it. Provide an npm script `seed` in catalog-service that inserts demo
   categories and products (idempotent) and sets initial stock through inventory.

4. Produce a short markdown block I can paste into docs/individual/: for each service the
   Render settings (Root Directory, Build Command, Start Command, Health Check Path) and the
   list of env var NAMES.
Do not create or edit any file outside my folders.
```

## Prompt 8 — Draft my documentation

```text
Read my final code in services/catalog-service, services/inventory-service,
frontend/app/(abdelrahman)/ and frontend/components/abdelrahman/, then write
docs/individual/Abdelrahman_Mamdouh_Documentation.md with EXACTLY these 10 numbered sections
(the course requires them):
 1. Overview of my microservices and the purpose of each.
 2. Architecture diagram (Mermaid flowchart) showing my 2 services, their 2 MongoDB databases,
    the API Gateway and the teammate services I integrate with (Notification — Zain; Order — Reham; Cart — Zain; Review/Wishlist — Ziad).
 3. API endpoints table per service: method, path, purpose, request example, response example
    (take examples from the real code and requests.http — do not invent fields).
 4. Database schemas: every collection and its fields (type, required, unique, index).
 5. Real-time feature: method (HTTP long polling), why it was chosen over the other four lab
    methods, the event flow step by step, and how to test it.
 6. Next.js pages: table of URL, file path, rendering method (CSR/SSR/SSG/ISR) and the reason.
 7. NestJS components: table mapping controller, service, module, pipes, interceptor, DTO and
    guard to class names AND file paths, for both services.
 8. Integration with teammates' services: each call, direction, payload, failure handling.
 9. Deployment: placeholders for each live URL (I will fill them), platforms used, and env
    var NAMES only — never values.
10. How to run and test locally, with placeholders like
    ![health](screenshots/abdelrahman/health-catalog.png) where I must insert screenshots,
    and a list of the screenshots I need to take.
Write in clear English, first person ("I implemented..."). Only describe what really exists in
the code; if something is missing, list it at the end under "TODO before submission".
```

## Prompt 9 — Discussion rehearsal

```text
Act as my CS425 instructor. Using ONLY my code (services/catalog-service,
services/inventory-service, my frontend pages), ask me 15 questions one at a time, the way an
examiner would in a project discussion: about my architecture, each NestJS building block and
where it is, my database design, my real-time feature (HTTP long polling) versus the other four
methods, CSR/SSR/SSG/ISR on my pages, integration with teammates, and deployment. Wait for my
answer after each question, then correct me briefly and point to the exact file and line.
At the end, give me a list of topics I must revise.
```

## Prompt L1 — Online smoke test script (for you)

```text
Create scripts/smoke-test.mjs at the repository root (Node 22, no dependencies, uses fetch).
Usage: node scripts/smoke-test.mjs <gatewayBaseUrl> <adminEmail> <adminPassword>.
Steps, printing ✓/✗ with timing for each and stopping on the first failure:
1 GET /health/all and wait (retry every 10 s up to 3 min) until all services are up.
2 Register a random customer, log in, log in as admin.
3 GET /api/products?limit=1 -> productId; GET /api/inventory/:id; admin PUT stock to 10.
4 Customer: POST /api/cart/items; GET /api/cart.
5 POST /api/orders (EXPRESS, sample address) -> orderId; POST /api/payments -> paymentId;
  POST /api/payments/:id/confirm success.
6 Poll GET /api/orders/:id up to 20 s until status PAID and trackingNumber exists.
7 GET /api/shipments/track/:trackingNumber; admin PATCH shipment to PACKED then IN_TRANSIT ->
  order becomes SHIPPED.
8 GET /api/notifications/unread-count > 0 for the customer.
9 POST /api/reviews for the product; GET summary.
10 GET /api/chat/topics; GET /api/categories; GET /api/payments/methods.
Print a summary table. Do not modify any service code. This file is shared tooling owned by me.
```
