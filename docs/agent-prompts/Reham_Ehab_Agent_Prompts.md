# Agent prompts — Reham Ehab — Individual Tasks

Paste each prompt into your AI coding agent, in order. Rules and explanations are in your Tasks PDF, section K.

## Prompt 0 — Context (paste first in every new agent session)

```text
You are helping me, Reham Ehab, implement MY part of a CS425
Service-Oriented Computing team project: an e-commerce system with NestJS microservices,
an API Gateway, an Auth service and a Next.js frontend, in a monorepo.

Before doing anything, read these files and summarise them back to me in 10 lines:
  README.md, AGENTS.md, docs/contracts/ (all files),
  services/order-service/ and services/payment-service/ (the base template),
  frontend/lib/ (api.ts, server-api.ts, auth.ts, server-auth.ts).

MY WORK (only this):
  1. services/order-service  — Order Service (port 4020, database order_db)
  2. services/payment-service  — Payment Service (port 4021, database payment_db)
  3. Real-time feature using Webhooks (HMAC-signed, with retries) (details in a later prompt)
  4. Next.js pages in frontend/app/(reham)/ and components in frontend/components/reham/
  5. My documentation in docs/individual/

HARD RULES — follow them in every step:
  - Only create/modify files inside: services/order-service/, services/payment-service/,
    frontend/app/(reham)/, frontend/components/reham/, docs/individual/.
    Exceptions allowed: in each of my services you MAY edit src/app.module.ts (to import my
    modules), src/config/env.validation.ts, .env.example, requests.http, package.json (deps).
  - NEVER modify: main.ts, src/common/**, src/health/**, tsconfig.json, nest-cli.json,
    gateway/, services/auth-service/, other students' services, frontend/app/layout.tsx,
    frontend/lib/**, frontend/components/shared/**. If you think one must change, STOP and
    tell me what and why so I can ask the team leader.
  - Do NOT run git commit, git push, git merge or git rebase. I commit myself.
  - Do NOT invent endpoints of other services. Only use the internal contracts listed in
    docs/contracts/. My contracts:
      I call C3, C4, C5, C6, C7, C11, C12 and C13; I provide C8, C9 and C10.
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

Reply only with your summary and "Ready for Prompt 1". Do not write code yet.
```

## Prompt 1 — Order Service: model, state machine, C8/C9, queries

```text
Implement the core of the Order Service in services/order-service (port 4020, db order_db),
folder src/orders/. (Checkout and webhooks come in later prompts.)
constants/order-status.ts: enum PENDING_PAYMENT|PAID|PAYMENT_FAILED|SHIPPED|DELIVERED|CANCELLED and
canTransition(from,to) for: PENDING_PAYMENT->PAID|PAYMENT_FAILED|CANCELLED; PAYMENT_FAILED->PAID|
CANCELLED; PAID->SHIPPED; SHIPPED->DELIVERED.
SCHEMAS (timestamps, expose id): Order {userId, items[{productId,name,price,quantity}] (_id:false),
subtotal, shippingFee, total, status, shippingAddress{fullName,line1,city,country,phone},
shippingMethod, paymentId?, shipmentId?, trackingNumber?, statusHistory[{status,at,note}]}; indexes
{userId:1,createdAt:-1}, {status:1}. ProcessedWebhookEvent {eventId unique, type, receivedAt}.
DTOs: AddressDto, CreateOrderDto, UpdateOrderStatusDto {status @IsIn(['SHIPPED','DELIVERED']),
shipmentId? @IsMongoId}, ListOrdersQueryDto {page,limit}.
CUSTOM BLOCKS: pipes/parse-order-status.pipe.ts (optional query value, uppercase, must be a
valid status else 400); guards/order-owner.guard.ts (load order by params.id via
OrdersService, 404 if missing, allow owner or admin else 403, attach order to request);
guards/internal-api-key.guard.ts (timingSafeEqual, 401).
OrdersService methods: findById, listFor(user, status?, page, limit) (customer: own; admin:
all), transition(order, to, note) (uses canTransition, 409 'Invalid order status transition
A -> B', pushes statusHistory), topProducts(limit) (aggregate PAID/SHIPPED/DELIVERED orders:
unwind items, group productId: name first, unitsSold sum quantity, revenue sum price*qty,
sort unitsSold desc).
ENDPOINTS: OrdersController @Controller('orders'): GET stats/top-products (public, declared
first); GET / (JWT, @Query('status', ParseOrderStatusPipe)); GET :id (JwtAuthGuard,
OrderOwnerGuard). InternalOrdersController @Controller('internal/orders')
(InternalApiKeyGuard): GET :id -> {id,userId,status,total,items,createdAt} (C8);
PATCH :id/status (UpdateOrderStatusDto) -> transition, store shipmentId -> {id,status} (C9).
requests.http, build, explain.
```

## Prompt 2 — Checkout saga, cancel, idempotency, teammate clients

```text
Add checkout to the Order Service.
CLIENTS in src/orders/clients/ (HttpModule timeout 5000, header x-internal-api-key, use
firstValueFrom; map 4xx from providers to the matching Nest exception with the provider's
message, network/5xx -> BadGatewayException('<Service> service unavailable')):
- CartClient: getCart(userId) GET ${CART_SERVICE_URL}/internal/cart/:userId (C3);
  clear(userId) DELETE same path (C4).
- InventoryClient: reserve(orderId, items) POST ${INVENTORY_SERVICE_URL}/internal/reservations
  (C5, 409 -> ConflictException with provider message); commit(orderId) (C6); release(orderId) (C7).
- ShippingClient: getMethods() GET ${SHIPPING_SERVICE_URL}/shipping/methods (C13, public);
  createShipment({orderId,userId,methodCode,address}) POST /internal/shipments (C11).
- NotificationClient.notify(dto) POST ${NOTIFICATION_SERVICE_URL}/internal/notifications (C12) —
  catch everything, log a warning, never throw.
OrdersService.checkout(user, dto) — implement as a saga with compensation:
 1 cart = getCart(user.sub); empty -> BadRequestException('Cart is empty').
 2 fee from getMethods() by dto.shippingMethod (400 if unknown); subtotal/total rounded 2dp.
 3 orderId = new Types.ObjectId(); inventory.reserve(orderId, items) (409 propagates; nothing saved).
 4 save order with _id=orderId, status PENDING_PAYMENT, history 'Order created'; if save throws
   -> inventory.release(orderId) (log if that fails too) and rethrow.
 5 cart.clear (log failure only). 6 notify ORDER_CREATED (link /orders/<id>).
cancel(user, id): only PENDING_PAYMENT or PAYMENT_FAILED; release stock if it was
PENDING_PAYMENT; transition CANCELLED; notify ORDER_CANCELLED.
CUSTOM INTERCEPTOR interceptors/idempotency.interceptor.ts: for requests with header
Idempotency-Key: key = userId + ':' + header; if cached (in-memory Map with 10-minute TTL and
cleanup) return of(cachedBody) without calling the handler; otherwise call next.handle() and
cache the result with tap(). Without the header, do nothing. Comment the single-instance
limitation (Redis in production).
ENDPOINTS: POST /orders (JwtAuthGuard, IdempotencyInterceptor) -> 201;
PATCH /orders/:id/cancel (JwtAuthGuard, OrderOwnerGuard).
Env: CART_SERVICE_URL, INVENTORY_SERVICE_URL, SHIPPING_SERVICE_URL, NOTIFICATION_SERVICE_URL.
requests.http (happy path, empty cart, idempotent repeat), build, explain the saga to me.
```

## Prompt 3 — Payment Service

```text
Implement services/payment-service (port 4021, db payment_db): module src/payments/ now; the
webhook module comes in the next prompt (create an empty WebhooksModule with a
WebhookDispatcherService.dispatch(event, data) stub that just logs).
SCHEMA Payment {orderId, userId, amount, currency default 'EGP', method default 'MOCK_CARD',
status PENDING|SUCCEEDED|FAILED, failureReason?, confirmedAt?}, timestamps, index {orderId:1}.
DTOs: CreatePaymentDto {orderId @IsMongoId}; ConfirmPaymentDto {outcome @IsIn(['success',
'failure'])}. CUSTOM: pipes/parse-object-id.pipe.ts; guards/roles.guard.ts + roles.decorator.ts;
guards/payment-owner.guard.ts (load payment by params.id, owner or admin else 403; for
/confirm only the owner); interceptors/logging.interceptor.ts.
OrderClient.getOrder(id): GET ${ORDER_SERVICE_URL}/internal/orders/:id (C8), x-internal-api-key.
PaymentsController @Controller('payments') with LoggingInterceptor, static routes first:
 GET methods (public) -> constant list [{code:'MOCK_CARD', name:'Card (test mode)', description:
   'Simulated card payment — no real card data is ever entered', available:true},
   {code:'CASH_ON_DELIVERY', name:'Cash on delivery', description:'Coming soon', available:false}];
 POST / (JWT): order = getOrder; order.userId !== user.sub -> 403; status not PENDING_PAYMENT/
   PAYMENT_FAILED -> 409 'Order is not payable'; existing PENDING payment for the order ->
   return it; else create with amount = order.total (NEVER from the client) -> 201;
 GET :id (JWT, ParseObjectIdPipe, PaymentOwnerGuard);
 POST :id/confirm (JWT, ParseObjectIdPipe, PaymentOwnerGuard): only PENDING else 409;
   success -> SUCCEEDED, failure -> FAILED + failureReason 'Card declined (simulated)';
   confirmedAt; then call dispatcher.dispatch('payment.succeeded'|'payment.failed',
   {paymentId, orderId, amount, currency, status, failureReason?}) WITHOUT awaiting delivery;
   return the payment.
Env ORDER_SERVICE_URL. requests.http, build, explain.
```

## Prompt 4 — Real-time feature: webhook dispatch (Payment) and receiver (Order)

```text
Implement signed webhooks end to end.
PAYMENT SIDE (services/payment-service/src/webhooks/):
- Schemas: WebhookSubscription {url, events[string], secret, active default true, description};
  WebhookDelivery {eventId unique (crypto.randomUUID), event, subscriptionId, url, payload,
  status PENDING|DELIVERED|FAILED, attempts default 0, lastStatusCode?, lastError?,
  nextRetryAt?, deliveredAt?}, timestamps.
- webhook-signer.ts: sign(secret, timestamp, rawBody) = 'sha256=' + HMAC-SHA256 hex of
  `${timestamp}.${rawBody}`. Pure function (unit-testable).
- WebhookSubscriptionsService.onModuleInit: upsert subscription for ORDER_WEBHOOK_URL with
  secret PAYMENT_WEBHOOK_SECRET and both events.
- WebhookDispatcherService: dispatch(event, data): build payload {id: eventId, type: event,
  createdAt, data}; for each active subscription listening to event create a delivery and
  call attempt(delivery) without awaiting. attempt(): body = JSON.stringify(payload) (send
  EXACTLY this string), timestamp = Math.floor(Date.now()/1000), headers Content-Type,
  X-Webhook-Id, X-Webhook-Event, X-Webhook-Timestamp, X-Webhook-Signature; POST with 5 s
  timeout; 2xx -> DELIVERED; else attempts++, store lastStatusCode/lastError; if attempts <
  WEBHOOK_MAX_ATTEMPTS (default 4) set nextRetryAt and setTimeout(2^attempts * 1000 ms) to retry;
  else FAILED. onApplicationBootstrap: resume PENDING deliveries (retry those with nextRetryAt
  in the past). retryManually(id): only FAILED -> reset to PENDING and attempt.
- WebhooksAdminController @Controller('payments/webhooks') (JWT + RolesGuard admin):
  GET subscriptions, POST subscriptions (CreateSubscriptionDto {url @IsUrl({require_tld:false}),
  events @IsIn each, secret? min 16 else generated, description?}), GET deliveries?status&page
  &limit, POST deliveries/:id/retry. Make sure these routes are not captured by payments/:id.
- Replace the stub in PaymentsService with the real dispatcher.
- scripts/sign-webhook.ts + npm script "sign-webhook": prints a ready-to-paste signed request
  for requests.http (used to test duplicates and bad signatures).
ORDER SIDE (services/order-service/src/orders/):
- guards/webhook-signature.guard.ts: read req.rawBody (Buffer; base main.ts enables rawBody),
  X-Webhook-Timestamp (reject if missing or |now - ts| > 300 s) and X-Webhook-Signature;
  recompute with PAYMENT_WEBHOOK_SECRET; constant-time compare; else UnauthorizedException.
- dto/payment-webhook.dto.ts with nested validation of data.
- webhooks.controller.ts @Controller('webhooks') POST payments (WebhookSignatureGuard,
  @HttpCode(200)): if eventId already in processed_webhook_events -> {received:true,
  duplicate:true}. Else process:
  payment.succeeded -> transition to PAID unless already PAID or later (idempotent), store
    paymentId; inventory.commit(orderId); if no shipmentId: shipping.createShipment(...) and
    store shipmentId + trackingNumber; notify ORDER_PAID.
  payment.failed -> transition to PAYMENT_FAILED unless already; inventory.release; notify
    ORDER_PAYMENT_FAILED.
  Only AFTER success insert the processed event (ignore duplicate-key race). On any error
  throw (500) so Payment retries. Return {received:true}.
- Env PAYMENT_WEBHOOK_SECRET (both services), ORDER_WEBHOOK_URL, WEBHOOK_MAX_ATTEMPTS.
Add a big comment at the top of the dispatcher and of the guard explaining the security and
reliability design. Then give me the manual test plan: happy path, order-service stopped
(retries visible), wrong signature, old timestamp, duplicate delivery.
```

## Prompt 5 — Frontend pages

```text
Create in frontend/app/(reham)/ (Tailwind, lib/ helpers (api.ts, server-api.ts, server-auth.ts), components in components/reham/):
1. /checkout — CSR: requires login; load GET /cart and GET /shipping/methods; AddressForm
   with client-side validation; method radio buttons showing fee; totals; "Place order" ->
   POST /orders with header Idempotency-Key (crypto.randomUUID() created once per page load)
   -> POST /payments {orderId} -> router.push(`/checkout/pay/${payment.id}`). Show API errors
   (409 stock, 400 empty cart) clearly. Disable the button while submitting.
2. /checkout/pay/[paymentId] — CSR: GET /payments/:id; big "TEST MODE — no card details are
   collected" banner; amount; buttons "Pay" and "Simulate failure" -> POST /payments/:id/confirm;
   then wait 1.5 s and router.push(`/orders/${payment.orderId}`). NO card input fields.
3. /admin/webhooks — CSR, admin only: table from GET /payments/webhooks/deliveries (status
   badge, event, attempts, lastStatusCode, lastError, deliveredAt) auto-refresh every 5 s,
   Retry button for FAILED. Also list subscriptions.
4. /orders — SSR (dynamic='force-dynamic', requireUser, serverFetch('/orders')): table with
   status badges. /orders/[id] — SSR: OrderStatusTimeline (statusHistory), items, totals,
   address, link `/track/${order.trackingNumber}` when it exists, CancelOrderButton (client)
   when cancellable.
5. /payment-methods — SSG (force-static; fetch ${API_URL}/payments/methods, force-cache,
   try/catch).
6. /best-sellers — ISR (revalidate=300; /orders/stats/top-products?limit=10; try/catch;
   "Generated at").
Comment "Rendering: X — because ..." on top of each page; update components/reham/nav-links.ts.
npm run build in frontend and show my routes in the route table.
```

## Prompt 6 — Unit tests and request files

```text
Add tests and request examples for both of my services (order-service, payment-service).

1. In each service create test/*.spec.ts unit tests with Jest for the service classes,
   mocking the Mongoose model (getModelToken) and any HttpService client. Minimum per
   service: one happy path per public endpoint method, plus these edge cases:
     Order: empty cart -> 400; inventory 409 is returned to the user as 409 and no order is
     saved; invalid state transition -> 409; OrderOwnerGuard blocks other users (403) but allows
     admin; webhook with bad signature -> 401; old timestamp -> 401; duplicate eventId is ignored
     (processed once); payment.succeeded commits stock, creates shipment, notifies.
     Payment: amount taken from Order (C8) not from the client; confirm twice -> 409; HMAC
     signature generation matches a known vector; delivery retried with back-off and marked
     FAILED after WEBHOOK_MAX_ATTEMPTS.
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
   ORDER_WEBHOOK_URL must be the PUBLIC Render URL of order-service + /webhooks/payments, and
   PAYMENT_WEBHOOK_SECRET must be identical in both services.

4. Produce a short markdown block I can paste into docs/individual/: for each service the
   Render settings (Root Directory, Build Command, Start Command, Health Check Path) and the
   list of env var NAMES.
Do not create or edit any file outside my folders.
```

## Prompt 8 — Draft my documentation

```text
Read my final code in services/order-service, services/payment-service,
frontend/app/(reham)/ and frontend/components/reham/, then write
docs/individual/Reham_Ehab_Documentation.md with EXACTLY these 10 numbered sections
(the course requires them):
 1. Overview of my microservices and the purpose of each.
 2. Architecture diagram (Mermaid flowchart) showing my 2 services, their 2 MongoDB databases,
    the API Gateway and the teammate services I integrate with (Cart — Zain; Inventory — Abdelrahman; Shipping — Retaj; Notification — Zain).
 3. API endpoints table per service: method, path, purpose, request example, response example
    (take examples from the real code and requests.http — do not invent fields).
 4. Database schemas: every collection and its fields (type, required, unique, index).
 5. Real-time feature: method (Webhooks (HMAC-signed, with retries)), why it was chosen over the other four lab
    methods, the event flow step by step, and how to test it.
 6. Next.js pages: table of URL, file path, rendering method (CSR/SSR/SSG/ISR) and the reason.
 7. NestJS components: table mapping controller, service, module, pipes, interceptor, DTO and
    guard to class names AND file paths, for both services.
 8. Integration with teammates' services: each call, direction, payload, failure handling.
 9. Deployment: placeholders for each live URL (I will fill them), platforms used, and env
    var NAMES only — never values.
10. How to run and test locally, with placeholders like
    ![health](screenshots/reham/health-order.png) where I must insert screenshots,
    and a list of the screenshots I need to take.
Write in clear English, first person ("I implemented..."). Only describe what really exists in
the code; if something is missing, list it at the end under "TODO before submission".
```

## Prompt 9 — Discussion rehearsal

```text
Act as my CS425 instructor. Using ONLY my code (services/order-service,
services/payment-service, my frontend pages), ask me 15 questions one at a time, the way an
examiner would in a project discussion: about my architecture, each NestJS building block and
where it is, my database design, my real-time feature (Webhooks (HMAC-signed, with retries)) versus the other four
methods, CSR/SSR/SSG/ISR on my pages, integration with teammates, and deployment. Wait for my
answer after each question, then correct me briefly and point to the exact file and line.
At the end, give me a list of topics I must revise.
```
