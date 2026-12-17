# Agent prompts — Zain Salem — Individual Tasks

Paste each prompt into your AI coding agent, in order. Rules and explanations are in your Tasks PDF, section K.

## Prompt 0 — Context (paste first in every new agent session)

```text
You are helping me, Zain Salem, implement MY part of a CS425
Service-Oriented Computing team project: an e-commerce system with NestJS microservices,
an API Gateway, an Auth service and a Next.js frontend, in a monorepo.

Before doing anything, read these files and summarise them back to me in 10 lines:
  README.md, AGENTS.md, docs/contracts/ (all files),
  services/cart-service/ and services/notification-service/ (the base template),
  frontend/lib/ (api.ts, server-api.ts, auth.ts, server-auth.ts).

MY WORK (only this):
  1. services/cart-service  — Cart Service (port 4050, database cart_db)
  2. services/notification-service  — Notification Service (port 4051, database notification_db)
  3. Real-time feature using HTTP short polling (details in a later prompt)
  4. Next.js pages in frontend/app/(zain)/ and components in frontend/components/zain/
  5. My documentation in docs/individual/

HARD RULES — follow them in every step:
  - Only create/modify files inside: services/cart-service/, services/notification-service/,
    frontend/app/(zain)/, frontend/components/zain/, docs/individual/.
    Exceptions allowed: in each of my services you MAY edit src/app.module.ts (to import my
    modules), src/config/env.validation.ts, .env.example, requests.http, package.json (deps).
  - NEVER modify: main.ts, src/common/**, src/health/**, tsconfig.json, nest-cli.json,
    gateway/, services/auth-service/, other students' services, frontend/app/layout.tsx,
    frontend/lib/**, frontend/components/shared/**. If you think one must change, STOP and
    tell me what and why so I can ask the team leader.
  - Do NOT run git commit, git push, git merge or git rebase. I commit myself.
  - Do NOT invent endpoints of other services. Only use the internal contracts listed in
    docs/contracts/. My contracts:
      I call C1; I provide C3, C4 and C12.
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
  - Prefer simple, readable code with comments over clever code.

Reply only with your summary and "Ready for Prompt 1". Do not write code yet.
```

## Prompt 1 — Notification Service (schemas, DTOs, CRUD, guard, pipe, interceptor)

```text
Implement the Notification Service in services/notification-service (port 4051, database
notification_db). Create a feature folder src/notifications/ with:

SCHEMAS (Mongoose, @Schema({ timestamps: true }), expose id not _id in JSON):
- Notification: audience ('user'|'admin', required), userId (string, required when
  audience==='user'), type (enum: ORDER_CREATED, ORDER_PAID, ORDER_PAYMENT_FAILED,
  ORDER_CANCELLED, SHIPMENT_UPDATED, LOW_STOCK, SUPPORT_REPLY), title (3-100), message (1-500),
  link (optional, must start with '/'), read (boolean, default false).
  Indexes: {userId:1, read:1}, {audience:1, read:1}, {createdAt:-1}.
- NotificationType: code (unique), description, audience. Seed the 7 types in
  NotificationsService.onModuleInit() using upsert with $setOnInsert (no duplicates on restart).
  Put the TYPES array and seed descriptions in constants/notification-types.ts.

DTOs (class-validator / class-transformer):
- CreateNotificationDto: audience @IsIn, userId @ValidateIf(audience==='user') @IsString
  @IsNotEmpty, type @IsIn(TYPES), title @Length(3,100), message @Length(1,500),
  link @IsOptional @Matches(/^\//).
- ListNotificationsQueryDto: page (int>=1, default 1), limit (int 1-50, default 20),
  unreadOnly (boolean, default false; transform 'true'/'false' strings).

CUSTOM BUILDING BLOCKS (write them, do not import from elsewhere):
- guards/internal-api-key.guard.ts: compares header x-internal-api-key with
  ConfigService INTERNAL_API_KEY using crypto.timingSafeEqual (handle different lengths);
  throws UnauthorizedException('Invalid internal API key').
- pipes/parse-object-id.pipe.ts: validates with Types.ObjectId.isValid, else
  BadRequestException('Invalid id').
- interceptors/logging.interceptor.ts: logs "METHOD url -> statusCode in Xms" with Nest Logger,
  also logs errors with their status.

CONTROLLERS (apply LoggingInterceptor to both):
- InternalNotificationsController @Controller('internal/notifications')
  @UseGuards(InternalApiKeyGuard): POST / -> 201 {id}.
- NotificationsController @Controller('notifications'):
  GET /types (public, no guard) -> list of types;
  and with @UseGuards(JwtAuthGuard) from src/common/auth:
  GET / (query DTO) -> {items,total,page,limit}, newest first;
  GET /unread-count -> {count, latestId, serverTime};
  PATCH /read-all -> {updated};   (declare BEFORE the :id route)
  PATCH /:id/read (ParseObjectIdPipe) -> updated notification, 404 if not found or not mine.
VISIBILITY RULE (in the service, one private helper used everywhere): a user sees
{audience:'user', userId:user.sub}; an admin (role==='admin') sees that OR {audience:'admin'}.

Register everything in NotificationsModule and import it in app.module.ts. Add requests for
every endpoint to requests.http (including failing ones). Run npm run build and fix errors.
Then explain each file to me and suggest commit messages (one per logical step).
```

## Prompt 2 — Cart Service (schemas, DTOs, Catalog client, endpoints, building blocks)

```text
Implement the Cart Service in services/cart-service (port 4050, database cart_db), feature
folder src/cart/.

SCHEMA: Cart {userId: string unique, items: CartItem[] default []}, timestamps.
CartItem sub-schema (@Schema({_id:false})): productId, name, price (>=0), image?, quantity (1-20).

DTOs: AddCartItemDto {productId @IsMongoId, quantity @IsInt @Min(1) @Max(20)};
PopularQueryDto {limit int 1-50 default 10}.

CUSTOM BLOCKS:
- pipes/parse-quantity.pipe.ts: converts value to number; must be an integer 1..20, else
  BadRequestException('quantity must be an integer between 1 and 20'). Used as
  @Body('quantity', ParseQuantityPipe) in PATCH.
- guards/internal-api-key.guard.ts: same behaviour as described in AGENTS.md (header
  x-internal-api-key vs INTERNAL_API_KEY, timingSafeEqual, 401 on failure). Write it in this service.
- interceptors/timing.interceptor.ts: measures handler time and sets response header
  X-Response-Time: <ms>ms (also on errors).

CATALOG CLIENT (clients/catalog.client.ts, @Injectable, HttpService from @nestjs/axios,
HttpModule.register({timeout:5000}) in CartModule):
- getProduct(id) -> GET ${CATALOG_SERVICE_URL}/products/${id} (contract C1, public endpoint,
  no key needed). Map 404 -> NotFoundException('Product not found'); timeouts and other errors
  -> BadGatewayException('Catalog service unavailable'). Use firstValueFrom.

CONTROLLERS (both with @UseInterceptors(TimingInterceptor)):
- CartController @Controller('cart'):
  GET /stats/popular (public) -> [{productId,name,timesInCarts,totalQuantity}] via aggregation
  ($unwind items, $group by productId, $sort timesInCarts desc, $limit).
  With @UseGuards(JwtAuthGuard), userId ALWAYS from @CurrentUser().sub:
  GET / -> cart response (empty cart if none, never 404);
  POST /items -> add or increase quantity; get product from Catalog first; 400 if
    product.isActive===false; 400 if resulting quantity > 20; store snapshot name/price/image;
  PATCH /items/:productId -> set quantity (ParseQuantityPipe), 404 'Item not in cart';
  DELETE /items/:productId -> remove, 404 if missing;
  DELETE / -> 204.
- InternalCartController @Controller('internal/cart') @UseGuards(InternalApiKeyGuard):
  GET /:userId -> {userId, items, subtotal} (contract C3); DELETE /:userId -> 204 (contract C4).
Response shape for user endpoints: {userId, items, subtotal, itemCount, updatedAt}; subtotal =
sum(price*quantity) rounded to 2 decimals; computed in a private toResponse() helper.
Use findOneAndUpdate with upsert where sensible so concurrent adds don't create two carts.

Register in CartModule, import in app.module.ts, add CATALOG_SERVICE_URL to
env.validation.ts and .env.example. Complete requests.http. Build, fix errors, explain
each file, suggest commit messages.
```

## Prompt 3 — Integration check with teammates

```text
Check my integration points against docs/contracts/ exactly (field names, status codes):
1. C1 (I call Catalog GET /products/:id): confirm CatalogClient matches the documented
   response {id,name,slug,price,images,categoryId,isActive}; use images[0] as image snapshot.
2. C3/C4 (Reham's Order calls my cart internal endpoints) and C12 (Order, Shipping and
   Inventory call POST /internal/notifications): confirm my responses match the contract
   byte-for-byte in field names and status codes. List any difference and fix MY side only.
3. Add a section "### Contract tests" to both requests.http files that calls each contract
   endpoint with the internal key and shows the expected response in a comment.
4. Write a short markdown note (I will send it to my teammates) with: base URL variable name,
   exact endpoint, headers, example body and example response for C3, C4 and C12.
Do not modify any other student's service.
```

## Prompt 4 — Real-time feature: notification bell (short polling)

```text
Replace the placeholder frontend/components/zain/NotificationBell.tsx with a real
'use client' component implementing HTTP SHORT POLLING (this is my graded real-time feature):
- Only active when the user is logged in (use the helper in frontend/lib/auth.ts to read the
  token cookie on the client; if none, render nothing).
- Poll GET /notifications/unread-count via clientFetch from frontend/lib/api.ts immediately
  on mount and then every 10000 ms (POLL_INTERVAL_MS constant at the top of the file).
- Never overlap requests (skip a tick if one is in flight).
- Pause while document.visibilityState === 'hidden'; poll immediately when visible again.
- On error switch to 30000 ms until the next success; clear timers on unmount.
- Show a bell icon (inline SVG) with a red badge showing count (hide when 0, "9+" above 9).
- When count increases or latestId changes compared with the previous poll (not on the very
  first poll), fetch GET /notifications?limit=1&unreadOnly=true and show a small toast
  (title + message) for 5 s, implemented inside my components folder (no new dependency).
- Clicking the bell navigates to /notifications.
- Add a code comment block at the top explaining why short polling was chosen and the flow.
Use Tailwind classes. Do not modify layout.tsx, Navbar or lib/. Then tell me exactly how to
test it in the browser (DevTools Network + creating a notification with requests.http).
```

## Prompt 5 — Frontend pages (CSR, SSR, SSG, ISR)

```text
Create my pages in frontend/app/(zain)/ following the rendering rules in AGENTS.md and the
helpers in frontend/lib/ (clientFetch from api.ts for the browser, serverFetch from
server-api.ts and requireUser from server-auth.ts for server components). Use Tailwind, simple clean UI, loading and error states.
1. /cart  -> app/(zain)/cart/page.tsx  — CSR: 'use client'; load GET /cart in useEffect; table
   of items using components/zain/CartItemRow.tsx with quantity +/- (PATCH), remove (DELETE),
   "Empty cart" (DELETE /cart), subtotal, and a "Proceed to checkout" link to /checkout.
   If not logged in, show a link to /login.
2. /notifications -> SSR: no 'use client'; export const dynamic = 'force-dynamic'; call
   requireUser() then await serverFetch('/notifications?limit=50'); list items (unread in
   bold, date, link); include components/zain/MarkAllReadButton.tsx ('use client', PATCH
   /notifications/read-all then router.refresh()).
3. /notification-types -> SSG: export const dynamic = 'force-static'; fetch
   `${process.env.API_URL}/notifications/types` with { cache: 'force-cache' } inside try/catch
   (empty-state message on failure so the build never fails); render a help table.
4. /trending -> ISR: export const revalidate = 120; fetch /cart/stats/popular?limit=10 inside
   try/catch; show rank, product name (link to /products/[productId]), timesInCarts; show
   "Last generated at <time>" so ISR can be demonstrated.
Add a top-of-file comment in each page: "Rendering: X — because ...".
Update components/zain/nav-links.ts with Cart and Trending. Run `npm run build` in frontend and
show me the route table lines for my 4 routes (they must show Static / Dynamic / revalidate).
```

## Prompt 6 — Unit tests and request files

```text
Add tests and request examples for both of my services (cart-service, notification-service).

1. In each service create test/*.spec.ts unit tests with Jest for the service classes,
   mocking the Mongoose model (getModelToken) and any HttpService client. Minimum per
   service: one happy path per public endpoint method, plus these edge cases:
     Cart: adding the same product twice increases quantity; quantity above 20 -> 400;
     product not found -> 404; inactive product -> 400; Catalog error -> 502;
     subtotal rounding. Notification: user cannot see another user's items; admin sees
     audience=admin; markRead on someone else's id -> 404; seeding is idempotent.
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
   Also confirm GET /cart/stats/popular and GET /notifications/types are public (no JWT).

4. Produce a short markdown block I can paste into docs/individual/: for each service the
   Render settings (Root Directory, Build Command, Start Command, Health Check Path) and the
   list of env var NAMES.
Do not create or edit any file outside my folders.
```

## Prompt 8 — Draft my documentation

```text
Read my final code in services/cart-service, services/notification-service,
frontend/app/(zain)/ and frontend/components/zain/, then write
docs/individual/Zain_Salem_Documentation.md with EXACTLY these 10 numbered sections
(the course requires them):
 1. Overview of my microservices and the purpose of each.
 2. Architecture diagram (Mermaid flowchart) showing my 2 services, their 2 MongoDB databases,
    the API Gateway and the teammate services I integrate with (Catalog — Abdelrahman; Order — Reham; Shipping — Retaj; Inventory — Abdelrahman).
 3. API endpoints table per service: method, path, purpose, request example, response example
    (take examples from the real code and requests.http — do not invent fields).
 4. Database schemas: every collection and its fields (type, required, unique, index).
 5. Real-time feature: method (HTTP short polling), why it was chosen over the other four lab
    methods, the event flow step by step, and how to test it.
 6. Next.js pages: table of URL, file path, rendering method (CSR/SSR/SSG/ISR) and the reason.
 7. NestJS components: table mapping controller, service, module, pipes, interceptor, DTO and
    guard to class names AND file paths, for both services.
 8. Integration with teammates' services: each call, direction, payload, failure handling.
 9. Deployment: placeholders for each live URL (I will fill them), platforms used, and env
    var NAMES only — never values.
10. How to run and test locally, with placeholders like
    ![health](screenshots/zain/health-cart.png) where I must insert screenshots,
    and a list of the screenshots I need to take.
Write in clear English, first person ("I implemented..."). Only describe what really exists in
the code; if something is missing, list it at the end under "TODO before submission".
```

## Prompt 9 — Discussion rehearsal

```text
Act as my CS425 instructor. Using ONLY my code (services/cart-service,
services/notification-service, my frontend pages), ask me 15 questions one at a time, the way an
examiner would in a project discussion: about my architecture, each NestJS building block and
where it is, my database design, my real-time feature (HTTP short polling) versus the other four
methods, CSR/SSR/SSG/ISR on my pages, integration with teammates, and deployment. Wait for my
answer after each question, then correct me briefly and point to the exact file and line.
At the end, give me a list of topics I must revise.
```
