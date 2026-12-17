# Agent prompts — Retaj Tamer — Individual Tasks

Paste each prompt into your AI coding agent, in order. Rules and explanations are in your Tasks PDF, section K.

## Prompt 0 — Context (paste first in every new agent session)

```text
You are helping me, Retaj Tamer, implement MY part of a CS425
Service-Oriented Computing team project: an e-commerce system with NestJS microservices,
an API Gateway, an Auth service and a Next.js frontend, in a monorepo.

Before doing anything, read these files and summarise them back to me in 10 lines:
  README.md, AGENTS.md, docs/contracts/ (all files),
  services/shipping-service/ and services/chat-service/ (the base template),
  frontend/lib/ (api.ts, server-api.ts, auth.ts, server-auth.ts).

MY WORK (only this):
  1. services/shipping-service  — Shipping Service (port 4030, database shipping_db)
  2. services/chat-service  — Support Chat Service (port 4031, database chat_db)
  3. Real-time feature using WebSockets (Socket.IO) (details in a later prompt)
  4. Next.js pages in frontend/app/(retaj)/ and components in frontend/components/retaj/
  5. My documentation in docs/individual/

HARD RULES — follow them in every step:
  - Only create/modify files inside: services/shipping-service/, services/chat-service/,
    frontend/app/(retaj)/, frontend/components/retaj/, docs/individual/.
    Exceptions allowed: in each of my services you MAY edit src/app.module.ts (to import my
    modules), src/config/env.validation.ts, .env.example, requests.http, package.json (deps).
  - NEVER modify: main.ts, src/common/**, src/health/**, tsconfig.json, nest-cli.json,
    gateway/, services/auth-service/, other students' services, frontend/app/layout.tsx,
    frontend/lib/**, frontend/components/shared/**. If you think one must change, STOP and
    tell me what and why so I can ask the team leader.
  - Do NOT run git commit, git push, git merge or git rebase. I commit myself.
  - Do NOT invent endpoints of other services. Only use the internal contracts listed in
    docs/contracts/. My contracts:
      I call C8, C9 and C12; I provide C11 and C13.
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

## Prompt 1 — Shipping Service

```text
Implement the Shipping Service in services/shipping-service (port 4030, db shipping_db).
Modules: src/shipments/ and src/shipping-methods/.
SCHEMAS (timestamps, expose id): Shipment {orderId unique, userId, trackingNumber unique,
methodCode, address{fullName,line1,city,country,phone}, status enum CREATED|PACKED|IN_TRANSIT|
OUT_FOR_DELIVERY|DELIVERED default CREATED, events[{status,note,at}], estimatedDelivery Date};
index {userId:1,createdAt:-1}. ShippingMethod {code unique, name, price, etaDays} seeded in
onModuleInit with upsert: STANDARD 50/5 days, EXPRESS 120/2, PICKUP 0/1.
constants/shipment-status.ts: enum + NEXT_STATUS map (one step forward only).
DTOs: CreateShipmentDto {orderId @IsMongoId, userId @IsString, methodCode @IsString,
address @ValidateNested @Type(()=>AddressDto)}; AddressDto (all strings required, phone
@Matches(/^\+?\d{8,15}$/)); UpdateShipmentStatusDto {note? @MaxLength(200)};
ListShipmentsQueryDto {status?, page, limit}.
CUSTOM BLOCKS: pipes/shipment-status.pipe.ts (uppercase, must be a valid status, else 400);
pipes/tracking-number.pipe.ts (uppercase, /^TRK-\d{8}-[A-Z0-9]{6}$/, else 400);
guards/roles.guard.ts + roles.decorator.ts (@Roles('admin') via SetMetadata + Reflector, 403);
guards/internal-api-key.guard.ts (x-internal-api-key vs INTERNAL_API_KEY, timingSafeEqual, 401);
interceptors/timing.interceptor.ts (X-Response-Time header).
CLIENTS (HttpModule timeout 5000, header x-internal-api-key):
- OrderClient.updateStatus(orderId, status:'SHIPPED'|'DELIVERED', shipmentId) -> PATCH
  ${ORDER_SERVICE_URL}/internal/orders/:id/status (C9); errors -> BadGatewayException(
  'Order service unavailable').
- NotificationClient.notify(dto) -> POST ${NOTIFICATION_SERVICE_URL}/internal/notifications (C12),
  catches ALL errors and only logs a warning.
ENDPOINTS:
- InternalShipmentsController POST /internal/shipments (InternalApiKeyGuard): validate
  methodCode exists (400), if a shipment for orderId exists return it with 200, else create
  (trackingNumber TRK-YYYYMMDD-6 random [A-Z0-9], retry on duplicate), estimatedDelivery =
  now + etaDays, first event {CREATED,'Shipment created'} -> 201.
- ShipmentsController (JwtAuthGuard, TimingInterceptor): GET track/:trackingNumber is PUBLIC
  (no JWT; TrackingNumberPipe; omit address and userId); GET mine; GET / (admin);
  GET :id (owner or admin, else 403); PATCH :id/status (admin; @Body('status',
  ShipmentStatusPipe) + UpdateShipmentStatusDto for note): check NEXT_STATUS (409 'Invalid
  status transition A → B'); if new status is IN_TRANSIT call OrderClient with SHIPPED, if
  DELIVERED call it with DELIVERED — BEFORE saving (on failure throw 502 and do not save);
  then save + push event; then NotificationClient.notify({audience:'user', userId,
  type:'SHIPMENT_UPDATED', title:'Shipment update', message:`Your shipment is now ${status}`,
  link:`/track/${trackingNumber}`}).
- ShippingMethodsController GET /shipping/methods (public).
Env: ORDER_SERVICE_URL, NOTIFICATION_SERVICE_URL. requests.http for everything (incl. C11
example for Reham). Build, explain, suggest commits.
```

## Prompt 2 — Support Chat Service (REST part)

```text
Implement the REST part of the Support Chat Service in services/chat-service (port 4031,
db chat_db), folder src/chat/.
SCHEMAS (timestamps, expose id): Conversation {customerId, customerName, agentId?, agentName?,
topicCode, subject(3-120), order?{orderId,status,total}, status OPEN|ASSIGNED|CLOSED default
OPEN, lastMessageAt}; indexes {customerId:1}, {status:1,lastMessageAt:-1}. Message
{conversationId, senderId, senderName, senderRole customer|agent, text}; index
{conversationId:1, createdAt:1}. Topic {code unique, title, description} seeded:
ORDER_ISSUE, PAYMENT, SHIPPING, RETURNS, OTHER (write helpful descriptions).
DTOs: CreateConversationDto {topicCode @IsIn, subject @Length(3,120), orderId? @IsMongoId,
firstMessage @Length(1,1000)}; SendMessageDto {conversationId @IsMongoId, text @IsString};
JoinConversationDto {conversationId @IsMongoId}; MessagesQueryDto {before? ISO date, limit 1-100
default 50}.
CUSTOM BLOCKS: pipes/sanitize-message.pipe.ts (works on an object with a text field OR a
string: trim, strip HTML tags, collapse whitespace; empty or >1000 -> BadRequestException for
HTTP / WsException for WS — detect via the metadata or make two small classes, explain the
choice); guards/roles.guard.ts + roles.decorator.ts; interceptors/logging.interceptor.ts.
CLIENTS: OrderClient.getOrder(id) -> GET ${ORDER_SERVICE_URL}/internal/orders/:id (C8) with
x-internal-api-key (404 -> NotFoundException, other -> 502); NotificationClient (C12,
fire-and-forget).
ChatService: createConversation(user, dto) — if orderId: getOrder, must belong to user (403),
store snapshot {orderId,status,total}; save first message; return conversation.
assertCanAccess(user, conversation): customer owner or role admin else ForbiddenException.
listFor(user, status?), getOne, getMessages (paginate by createdAt < before, newest limit,
returned in ascending order), close(user, id), saveMessage(user, conversationId, text) (rejects
CLOSED: 'Conversation is closed'; updates lastMessageAt; if sender is agent -> notify customer
SUPPORT_REPLY link /support/chat?c=<id>), assignAgent(admin, id).
ChatController @Controller('chat') with LoggingInterceptor: GET topics (public), POST
conversations, GET conversations, GET conversations/:id, GET conversations/:id/messages, PATCH
conversations/:id/close — all JWT except topics. Leave clearly marked hooks where the WebSocket
gateway will be notified (next prompt). Env ORDER_SERVICE_URL, NOTIFICATION_SERVICE_URL,
CORS_ORIGIN. requests.http, build, explain.
```

## Prompt 3 — Integration check

```text
Verify every contract I use or provide against docs/contracts/: C8 (I call Order
GET /internal/orders/:id), C9 (I call PATCH /internal/orders/:id/status with
SHIPPED|DELIVERED), C11 (I provide POST /internal/shipments — Reham calls it), C12 (I call
POST /internal/notifications). Check paths, headers, bodies, status codes and field names; fix
only my side. Add "### Contract tests" to both requests.http files. Write a short message I can
send to Reham with the exact C11 request/response (including the idempotent 200 case) and
what I need from her for C8/C9. Explain what happens in each flow if order-service or
notification-service is down.
```

## Prompt 4 — Real-time feature: Socket.IO gateway + chat UI

```text
Implement my graded real-time feature with WEBSOCKETS (Socket.IO).
BACKEND services/chat-service/src/chat/chat.gateway.ts:
@WebSocketGateway({ namespace:'/support', cors:{ origin: CORS_ORIGIN split by comma,
credentials:true } }) implementing OnGatewayConnection/OnGatewayDisconnect.
- handleConnection: token = client.handshake.auth?.token; verify with JwtService (same
  JWT_SECRET, register JwtModule in ChatModule); on failure emit 'exception' and disconnect;
  store client.data.user = {sub,name,role}; admins join room 'agents'. Log connects.
- guards/ws-jwt.guard.ts: CanActivate using context.switchToWs().getClient().data.user,
  else throw WsException('Unauthorized'). Apply @UseGuards(WsJwtGuard) to the gateway class.
- Use a ValidationPipe configured for WS (exceptionFactory -> WsException) for DTOs, and
  SanitizeMessagePipe on send_message: @MessageBody(SanitizeMessagePipe) dto: SendMessageDto.
- @SubscribeMessage handlers returning acks:
  join_conversation -> assertCanAccess -> client.join('conv:'+id) -> {ok:true, conversation,
    messages: last 50}; errors -> {ok:false, error:message}.
  leave_conversation -> client.leave.
  send_message -> chatService.saveMessage (persist FIRST) -> server.to('conv:'+id).emit(
    'message_received', message); if sender is customer also emit 'new_customer_message' to
    'agents'; ack {ok:true, message}.
  typing -> client.to('conv:'+id).emit('user_typing', {conversationId,userId,name,isTyping}).
  agent_join (admin only, else {ok:false,error:'Forbidden'}) -> assignAgent -> join room ->
    emit 'agent_joined' to room.
  close_conversation -> chatService.close -> emit 'conversation_closed' to room.
- Inject the gateway into REST flow: when a conversation is created via REST emit
  'conversation_created' to 'agents'; when closed via REST emit 'conversation_closed'.
  Avoid circular imports (use forwardRef or an events service) and explain the choice.
FRONTEND (frontend/components/retaj/):
- useSupportSocket.ts: 'use client' hook; io(`${process.env.NEXT_PUBLIC_WS_URL}/support`,
  {path:'/socket.io', auth:{token}, transports:['websocket','polling']}); exposes status
  (connected/reconnecting), join, send, typing, agentJoin, close and event subscriptions;
  disconnects on unmount.
- ChatWindow.tsx (messages list auto-scroll, input, typing indicator with 1.5 s debounce,
  'agent joined' banner, closed state), ConversationList.tsx.
- Top-of-file comment: why WebSockets and the event flow.
Then list exact manual test steps (two browsers, DevTools WS frames, forbidden join test).
```

## Prompt 5 — Frontend pages (CSR, SSR, SSG, ISR)

```text
Create in frontend/app/(retaj)/ with Tailwind and lib/ helpers (api.ts, server-api.ts, server-auth.ts):
1. /support/chat — CSR ('use client'): requires login; ConversationList of my conversations
   (GET /chat/conversations), "New conversation" form (topic select from GET /chat/topics,
   subject, optional order id, first message -> POST /chat/conversations), ChatWindow for the
   selected one (query param ?c=<id> selects it). Uses useSupportSocket.
2. /admin/support — CSR: admin only (show 403 message otherwise); columns Waiting (OPEN) /
   Mine (ASSIGNED) / Closed; live updates from 'conversation_created' and
   'new_customer_message'; Join button -> agent_join; ChatWindow; Close button; shows order
   snapshot.
3. /track/[trackingNo] — SSR: export const dynamic='force-dynamic'; await serverFetch(
   `/shipments/track/${params.trackingNo}`); TrackingTimeline.tsx (server component) with the
   events; friendly 400/404 messages; a small form to enter another tracking number.
4. /shipping-info — SSG: export const dynamic='force-static'; fetch ${API_URL}/shipping/methods
   with {cache:'force-cache'} in try/catch; table of methods, prices, delivery days.
5. /support — ISR: export const revalidate=3600; fetch /chat/topics in try/catch; topic cards
   with descriptions and a "Chat with us" button linking to /support/chat; "Generated at".
Each page starts with "Rendering: X — because ...". Update components/retaj/nav-links.ts.
Run npm run build in frontend and show my routes' lines in the route table.
```

## Prompt 6 — Unit tests and request files

```text
Add tests and request examples for both of my services (shipping-service, chat-service).

1. In each service create test/*.spec.ts unit tests with Jest for the service classes,
   mocking the Mongoose model (getModelToken) and any HttpService client. Minimum per
   service: one happy path per public endpoint method, plus these edge cases:
     Shipping: invalid status transition (e.g. CREATED -> DELIVERED) -> 409; a second create for
     the same order returns the existing shipment (idempotent); tracking number format; status change calls Order (C9) and
     Notification (C12) and a Notification failure does not fail the request. Chat: a customer
     cannot join another customer's conversation; messages are persisted before being emitted;
     SanitizeMessagePipe trims/strips HTML and rejects empty or >1000-char text; WsJwtGuard
     rejects a missing/invalid token.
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
   The Socket.IO server must accept connections both via the gateway (path /socket.io) and
   directly (CORS_ORIGIN from env, transports ['websocket','polling']).

4. Produce a short markdown block I can paste into docs/individual/: for each service the
   Render settings (Root Directory, Build Command, Start Command, Health Check Path) and the
   list of env var NAMES.
Do not create or edit any file outside my folders.
```

## Prompt 8 — Draft my documentation

```text
Read my final code in services/shipping-service, services/chat-service,
frontend/app/(retaj)/ and frontend/components/retaj/, then write
docs/individual/Retaj_Tamer_Documentation.md with EXACTLY these 10 numbered sections
(the course requires them):
 1. Overview of my microservices and the purpose of each.
 2. Architecture diagram (Mermaid flowchart) showing my 2 services, their 2 MongoDB databases,
    the API Gateway and the teammate services I integrate with (Order — Reham; Notification — Zain).
 3. API endpoints table per service: method, path, purpose, request example, response example
    (take examples from the real code and requests.http — do not invent fields).
 4. Database schemas: every collection and its fields (type, required, unique, index).
 5. Real-time feature: method (WebSockets (Socket.IO)), why it was chosen over the other four lab
    methods, the event flow step by step, and how to test it.
 6. Next.js pages: table of URL, file path, rendering method (CSR/SSR/SSG/ISR) and the reason.
 7. NestJS components: table mapping controller, service, module, pipes, interceptor, DTO and
    guard to class names AND file paths, for both services.
 8. Integration with teammates' services: each call, direction, payload, failure handling.
 9. Deployment: placeholders for each live URL (I will fill them), platforms used, and env
    var NAMES only — never values.
10. How to run and test locally, with placeholders like
    ![health](screenshots/retaj/health-shipping.png) where I must insert screenshots,
    and a list of the screenshots I need to take.
Write in clear English, first person ("I implemented..."). Only describe what really exists in
the code; if something is missing, list it at the end under "TODO before submission".
```

## Prompt 9 — Discussion rehearsal

```text
Act as my CS425 instructor. Using ONLY my code (services/shipping-service,
services/chat-service, my frontend pages), ask me 15 questions one at a time, the way an
examiner would in a project discussion: about my architecture, each NestJS building block and
where it is, my database design, my real-time feature (WebSockets (Socket.IO)) versus the other four
methods, CSR/SSR/SSG/ISR on my pages, integration with teammates, and deployment. Wait for my
answer after each question, then correct me briefly and point to the exact file and line.
At the end, give me a list of topics I must revise.
```
