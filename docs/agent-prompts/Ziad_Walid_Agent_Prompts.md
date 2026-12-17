# Agent prompts — Ziad Walid — Individual Tasks

Paste each prompt into your AI coding agent, in order. Rules and explanations are in your Tasks PDF, section K.

## Prompt 0 — Context (paste first in every new agent session)

```text
You are helping me, Ziad Walid, implement MY part of a CS425
Service-Oriented Computing team project: an e-commerce system with NestJS microservices,
an API Gateway, an Auth service and a Next.js frontend, in a monorepo.

Before doing anything, read these files and summarise them back to me in 10 lines:
  README.md, AGENTS.md, docs/contracts/ (all files),
  services/review-service/ and services/wishlist-service/ (the base template),
  frontend/lib/ (api.ts, server-api.ts, auth.ts, server-auth.ts).

MY WORK (only this):
  1. services/review-service  — Review & Rating Service (port 4040, database review_db)
  2. services/wishlist-service  — Wishlist Service (port 4041, database wishlist_db)
  3. Real-time feature using Server-Sent Events (SSE) (details in a later prompt)
  4. Next.js pages in frontend/app/(ziad)/ and components in frontend/components/ziad/
  5. My documentation in docs/individual/

HARD RULES — follow them in every step:
  - Only create/modify files inside: services/review-service/, services/wishlist-service/,
    frontend/app/(ziad)/, frontend/components/ziad/, docs/individual/.
    Exceptions allowed: in each of my services you MAY edit src/app.module.ts (to import my
    modules), src/config/env.validation.ts, .env.example, requests.http, package.json (deps).
  - NEVER modify: main.ts, src/common/**, src/health/**, tsconfig.json, nest-cli.json,
    gateway/, services/auth-service/, other students' services, frontend/app/layout.tsx,
    frontend/lib/**, frontend/components/shared/**. If you think one must change, STOP and
    tell me what and why so I can ask the team leader.
  - Do NOT run git commit, git push, git merge or git rebase. I commit myself.
  - Do NOT invent endpoints of other services. Only use the internal contracts listed in
    docs/contracts/. My contracts:
      I call C1 and C2.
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

## Prompt 1 — Review Service (CRUD, summary, guard, pipes, interceptor)

```text
Implement the Review & Rating Service in services/review-service (port 4040, db review_db),
feature folder src/reviews/.
SCHEMA Review (timestamps, expose id): productId, userId, userName, rating (int 1-5),
title (3-80), comment (10-1000). Indexes: unique {productId:1,userId:1}; {productId:1,createdAt:-1};
{userId:1}.
DTOs: CreateReviewDto {productId @IsMongoId, rating @IsInt @Min(1) @Max(5), title @Length(3,80),
comment @Length(10,1000)}; ReviewQueryDto {page int>=1 default 1, limit int 1-50 default 10}.
CUSTOM BLOCKS (write them in this service):
- pipes/parse-rating.pipe.ts: class ParseRatingPipe implements PipeTransform, constructor
  option {optional?: boolean}; undefined/'' allowed when optional; otherwise must be integer 1-5,
  else BadRequestException('rating must be an integer between 1 and 5').
- pipes/parse-object-id.pipe.ts (Types.ObjectId.isValid, else 400 'Invalid id').
- guards/review-owner.guard.ts: uses ReviewsService.findById(params.id) (404 if missing);
  allow if review.userId === request.user.sub or request.user.role === 'admin'; else
  ForbiddenException('You can only delete your own review'). Applied after JwtAuthGuard.
- interceptors/logging.interceptor.ts: "METHOD url -> status in Xms" via Nest Logger.
CATALOG CLIENT (clients/catalog.client.ts, HttpModule timeout 5000):
- getProduct(id): GET ${CATALOG_SERVICE_URL}/products/:id (C1) 404 -> NotFoundException(
  'Product not found'), other errors -> BadGatewayException('Catalog service unavailable').
- getProductsBatch(ids): POST ${CATALOG_SERVICE_URL}/internal/products/batch {ids} with header
  x-internal-api-key (C2).
CONTROLLER @Controller('reviews') with @UseInterceptors(LoggingInterceptor). Declare static
routes BEFORE parameter routes:
  GET mine (JWT) ; GET top-rated?limit&minReviews (public) ; GET guidelines (public, from
  constants/review-guidelines.ts: {rules:string[5], stars:{1..5 labels}}) ;
  GET product/:productId (public; ReviewQueryDto + @Query('rating', new ParseRatingPipe(
  {optional:true}))) -> {items,total,page,limit} newest first ;
  GET product/:productId/summary (public) -> {productId, average(1 decimal, 0 if none), count,
  distribution:{"1".."5"}} via aggregation ;
  POST / (JWT) -> 201 review; userId/userName from @CurrentUser() (sub, name); check product
  with getProduct first; duplicate key (code 11000) -> ConflictException('You already
  reviewed this product') ;
  DELETE :id (JwtAuthGuard, ReviewOwnerGuard, ParseObjectIdPipe) -> 204.
topRated: aggregate avg/count per productId with count >= minReviews, sort avg desc then
count desc, limit; then ONE getProductsBatch call to add names (skip products not returned).
Leave a clearly marked TODO where SSE events will be emitted (next prompts).
Register module, import in app.module.ts, env CATALOG_SERVICE_URL, requests.http, build, explain.
```

## Prompt 2 — Wishlist Service

```text
Implement the Wishlist Service in services/wishlist-service (port 4041, db wishlist_db),
feature folder src/wishlist/.
SCHEMA Wishlist {userId string unique, items:[{productId string, addedAt Date}] (sub-schema
_id:false)}, timestamps. Max 50 items.
DTO AddWishlistItemDto {productId @IsMongoId}.
CUSTOM BLOCKS: pipes/parse-object-id.pipe.ts; guards/wishlist-owner.guard.ts (allow when
params.userId === user.sub or role admin, else 403 'You can only view your own wishlist');
interceptors/timing.interceptor.ts (header X-Response-Time: <ms>ms, also on errors).
CATALOG CLIENT: same behaviour as in review-service (C1 getProduct, C2 getProductsBatch with
x-internal-api-key, 5s timeout) — write it again in THIS service.
CONTROLLER @Controller('wishlist') @UseGuards(JwtAuthGuard) @UseInterceptors(TimingInterceptor):
  GET / -> {userId, count, catalogAvailable, items:[{productId, addedAt, name, price, image,
    isActive}]} enriched with ONE batch call; if the batch call fails return items without
    details and catalogAvailable:false (do NOT throw);
  POST /items with @HttpCode(200) -> verify product with getProduct (404/502 as usual); add it
    only if not present (idempotent, always 200 with the list); 51st -> 400
    'Wishlist is full (50 items)'. Use an atomic update so duplicates are impossible;
  DELETE /items/:productId (ParseObjectIdPipe) -> updated list, 404 'Product not in wishlist';
  GET /contains/:productId (ParseObjectIdPipe) -> {inWishlist:boolean};
  GET /users/:userId (WishlistOwnerGuard) -> that user's wishlist.
No wishlist yet -> empty list, never 404. Register module, env, requests.http, build, explain.
```

## Prompt 3 — Integration check

```text
Compare my CatalogClient code in BOTH services with docs/contracts/ C1 and C2 exactly (paths,
header x-internal-api-key, response fields id,name,price,image/images,isActive, status codes).
Fix only my side. Add a "### Contract tests" section to both requests.http files that calls C1
and C2 directly on catalog-service (http://localhost:4010) with the internal key. Then explain
to me what happens in each of my endpoints when catalog-service is stopped, and verify it by
reading the code paths (timeouts, 502, graceful degradation in GET /wishlist).
```

## Prompt 4 — Real-time feature: SSE live reviews (backend + frontend)

```text
Implement my graded real-time feature with SERVER-SENT EVENTS.
BACKEND (services/review-service/src/reviews/):
1. review-events.service.ts: @Injectable with private Subject<{productId:string; type:
   'review.created'|'review.deleted'; data:any}>; emit(event); stream(productId):
   Observable<MessageEvent> = merge(
     subject.pipe(filter(e => e.productId === productId), map(e => ({type:e.type, data:e.data}))),
     interval(SSE_HEARTBEAT_MS from config, default 15000).pipe(map(() => ({type:'ping',
       data:{t:new Date().toISOString()}}))) ).
2. In ReviewsController add @Sse('stream/:productId') (public, ParseObjectIdPipe on productId)
   returning reviewEvents.stream(productId). Place it before parameter routes.
3. In ReviewsService.create(): after saving, compute summary and emit 'review.created' with
   {review, summary}. In remove(): emit 'review.deleted' with {reviewId, summary}.
4. Add SSE_HEARTBEAT_MS to env.validation.ts and .env.example.
FRONTEND: replace the placeholder frontend/components/ziad/LiveReviews.tsx ('use client',
props {productId}):
- On mount: load GET /reviews/product/:id?limit=10 and /summary with clientFetch.
- Open new EventSource(`${process.env.NEXT_PUBLIC_API_URL}/reviews/stream/${productId}`);
  addEventListener('review.created', ...) prepend review (avoid duplicates by id) and replace
  summary; 'review.deleted' removes it; ignore 'ping'. Close on unmount.
- Show a status badge: "● Live" (connected), "Reconnecting…" (readyState CONNECTING).
- Show average with StarRating.tsx, count, distribution bars, list of reviews.
- Include ReviewForm.tsx (only when logged in): rating stars, title, comment, POST /reviews,
  show API error messages (409, 400). Do NOT add the new review locally after POST — it must
  arrive through SSE (this proves the real-time path).
- Top-of-file comment explaining why SSE was chosen and the event flow.
Then give me the exact test steps (curl -N, two browser windows, DevTools EventStream tab).
```

## Prompt 5 — Frontend pages (CSR, SSR, SSG, ISR)

```text
Create my pages in frontend/app/(ziad)/ using frontend/lib/ helpers (api.ts, server-api.ts, server-auth.ts) and Tailwind:
1. /wishlist — CSR: 'use client'; GET /wishlist in useEffect; product cards (image, name,
   price, link to /products/[id]), Remove button (DELETE), banner when catalogAvailable is
   false; login link if not logged in. Also create components/ziad/WishlistButton.tsx
   ('use client' heart toggle using /wishlist/contains/:id, POST and DELETE) for reuse.
2. /account/reviews — SSR: export const dynamic = 'force-dynamic'; requireUser(); await
   serverFetch('/reviews/mine'); list with product link, stars, date and a small client
   DeleteReviewButton (inside components/ziad/) that calls DELETE then router.refresh().
3. /review-guidelines — SSG: export const dynamic = 'force-static'; fetch
   `${process.env.API_URL}/reviews/guidelines` with {cache:'force-cache'} in try/catch with an
   empty state; render the rules and the star scale.
4. /top-rated — ISR: export const revalidate = 300; fetch /reviews/top-rated?limit=10 in
   try/catch; ranked list with average stars, count and link; show "Generated at <time>".
Each page starts with a comment "Rendering: X — because ...". Update
components/ziad/nav-links.ts (Wishlist, Top rated). Run npm run build in frontend and show
me the lines of the route table for my routes.
```

## Prompt 6 — Unit tests and request files

```text
Add tests and request examples for both of my services (review-service, wishlist-service).

1. In each service create test/*.spec.ts unit tests with Jest for the service classes,
   mocking the Mongoose model (getModelToken) and any HttpService client. Minimum per
   service: one happy path per public endpoint method, plus these edge cases:
     Review: rating outside 1-5 -> 400 (ParseRatingPipe); second review by same user on the
     same product -> 409; product not found -> 404; only owner or admin can delete -> 403;
     summary average rounding; creating a review emits an SSE event. Wishlist: adding twice
     does not duplicate; removing a missing item -> 404; Catalog batch error -> 502.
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
   Make sure the SSE endpoint sends a heartbeat comment every SSE_HEARTBEAT_MS (default 15000)
   so Render and the gateway do not close idle streams, and sets X-Accel-Buffering: no.

4. Produce a short markdown block I can paste into docs/individual/: for each service the
   Render settings (Root Directory, Build Command, Start Command, Health Check Path) and the
   list of env var NAMES.
Do not create or edit any file outside my folders.
```

## Prompt 8 — Draft my documentation

```text
Read my final code in services/review-service, services/wishlist-service,
frontend/app/(ziad)/ and frontend/components/ziad/, then write
docs/individual/Ziad_Walid_Documentation.md with EXACTLY these 10 numbered sections
(the course requires them):
 1. Overview of my microservices and the purpose of each.
 2. Architecture diagram (Mermaid flowchart) showing my 2 services, their 2 MongoDB databases,
    the API Gateway and the teammate services I integrate with (Catalog — Abdelrahman).
 3. API endpoints table per service: method, path, purpose, request example, response example
    (take examples from the real code and requests.http — do not invent fields).
 4. Database schemas: every collection and its fields (type, required, unique, index).
 5. Real-time feature: method (Server-Sent Events (SSE)), why it was chosen over the other four lab
    methods, the event flow step by step, and how to test it.
 6. Next.js pages: table of URL, file path, rendering method (CSR/SSR/SSG/ISR) and the reason.
 7. NestJS components: table mapping controller, service, module, pipes, interceptor, DTO and
    guard to class names AND file paths, for both services.
 8. Integration with teammates' services: each call, direction, payload, failure handling.
 9. Deployment: placeholders for each live URL (I will fill them), platforms used, and env
    var NAMES only — never values.
10. How to run and test locally, with placeholders like
    ![health](screenshots/ziad/health-review.png) where I must insert screenshots,
    and a list of the screenshots I need to take.
Write in clear English, first person ("I implemented..."). Only describe what really exists in
the code; if something is missing, list it at the end under "TODO before submission".
```

## Prompt 9 — Discussion rehearsal

```text
Act as my CS425 instructor. Using ONLY my code (services/review-service,
services/wishlist-service, my frontend pages), ask me 15 questions one at a time, the way an
examiner would in a project discussion: about my architecture, each NestJS building block and
where it is, my database design, my real-time feature (Server-Sent Events (SSE)) versus the other four
methods, CSR/SSR/SSG/ISR on my pages, integration with teammates, and deployment. Wait for my
answer after each question, then correct me briefly and point to the exact file and line.
At the end, give me a list of topics I must revise.
```
