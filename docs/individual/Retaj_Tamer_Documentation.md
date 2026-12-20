# Retaj Tamer — Individual Documentation

CS425 Service-Oriented Computing · E-commerce team project · Services: **Shipping Service** and **Support Chat Service** · Real-time method: **WebSockets (Socket.IO)**

---

## 1. Overview

I implemented two NestJS microservices, each with its own MongoDB database.

### Shipping Service (`services/shipping-service`, port 4030, database `shipping_db`)

**Purpose:** fulfilment of paid orders. When an order is paid, order-service asks my service to create a shipment. I give it a tracking number, store the delivery address and let admins move it through `CREATED → PACKED → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED`. Anyone with the tracking number can see the public timeline.

**Main business rules**

1. One shipment per order (`orderId` is unique). Calling C11 again for the same order returns the existing shipment with `200`, which makes it idempotent for retried webhooks.
2. Tracking number format `TRK-YYYYMMDD-XXXXXX` (6 random uppercase letters/digits), unique. On a collision I generate a new one.
3. `methodCode` must exist in `shipping_methods`, otherwise `400`. Seeded methods: STANDARD 50 EGP / 5 days, EXPRESS 120 EGP / 2 days, PICKUP 0 EGP / 1 day.
4. The status moves **one step forward only**, otherwise `409 Invalid status transition A → B`. Each change appends `{status, note, at}` to `events`.
5. `IN_TRANSIT` → Order C9 `SHIPPED`; `DELIVERED` → Order C9 `DELIVERED`. Order is called **first**: if it fails, I return `502` and the shipment is not changed, so the two services never disagree.
6. Every change notifies the customer (C12 `SHIPMENT_UPDATED`, link `/track/<trackingNumber>`), fire-and-forget.
7. Public tracking never shows the address or user id. Customers see their own shipments; admins see all.

**Owns:** `shipments`, `shipping_methods`.

### Support Chat Service (`services/chat-service`, port 4031, database `chat_db`)

**Purpose:** a customer opens a support conversation (topic, subject, optional order) and chats live with a support agent (admin). Messages are saved, so history survives refreshes and restarts.

**Main business rules**

1. If `orderId` is given I call Order C8. The order must belong to the customer (`order.userId === user.sub`), otherwise `403`. I store a snapshot `{orderId, status, total}`.
2. Status `OPEN` (waiting) → `ASSIGNED` (agent joined) → `CLOSED`. Closed conversations accept no messages (`Conversation is closed`).
3. Only the owner of a conversation or an admin can read, join or send (`assertCanAccess`, used by REST **and** WebSocket).
4. Messages are 1–1000 characters after trimming, HTML is stripped (`SanitizeMessagePipe`), and they are saved to MongoDB **before** being broadcast.
5. When an agent replies, the customer is notified (C12 `SUPPORT_REPLY`, link `/support/chat?c=<id>`), fire-and-forget.
6. Help topics (ORDER_ISSUE, PAYMENT, SHIPPING, RETURNS, OTHER) are seeded and public.

**Owns:** `conversations`, `messages`, `topics`.

---

## 2. Architecture diagram

```mermaid
flowchart TB
  FE["Next.js frontend (Vercel)<br/>/support/chat · /admin/support (CSR)<br/>/track/[trackingNo] (SSR) · /shipping-info (SSG) · /support (ISR)"]
  GW["API Gateway :4000<br/>/api/shipments, /api/shipping → shipping<br/>/api/chat, /socket.io (WS upgrade) → chat"]
  FE -->|"HTTPS /api/*"| GW
  FE <-.->|"WebSocket /socket.io<br/>namespace /support"| GW

  subgraph RETAJ["My services (Retaj)"]
    SHIP["Shipping Service :4030"]
    CHAT["Support Chat Service :4031<br/>[WebSockets / Socket.IO]"]
    SDB[("shipping_db<br/>shipments, shipping_methods")]
    CDB[("chat_db<br/>conversations, messages, topics")]
    SHIP --- SDB
    CHAT --- CDB
  end

  GW --> SHIP
  GW <-.-> CHAT

  ORDER["Order Service (Reham) :4020"]
  NOTIF["Notification Service (Zain) :4051"]

  ORDER -->|"C11 POST /internal/shipments<br/>C13 GET /shipping/methods"| SHIP
  SHIP -->|"C9 PATCH /internal/orders/:id/status"| ORDER
  SHIP -->|"C12 SHIPMENT_UPDATED"| NOTIF
  CHAT -->|"C8 GET /internal/orders/:id"| ORDER
  CHAT -->|"C12 SUPPORT_REPLY"| NOTIF
```

Service-to-service calls go directly between services (not through the gateway) with the header `x-internal-api-key`. The gateway blocks every public `/internal/*` path.

---

## 3. API endpoints

Through the gateway: `/api` + path. Directly: `http://localhost:4030` (shipping), `http://localhost:4031` (chat). Errors use the team format `{statusCode, error, message, path, timestamp}`. Every request below is also in each service's `requests.http`.

### 3.1 Shipping Service

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/internal/shipments` | internal key | **C11**: create the shipment of a paid order (idempotent) |
| GET | `/shipments/track/:trackingNumber` | public | Public tracking (SSR page) |
| GET | `/shipments/mine?status=&page=&limit=` | JWT | My shipments |
| GET | `/shipments?status=&page=&limit=` | JWT admin | All shipments |
| GET | `/shipments/:id` | JWT owner/admin | One shipment with address |
| PATCH | `/shipments/:id/status` | JWT admin | Next status (+ Order C9 + Notification C12) |
| GET | `/shipping/methods` | public | **C13**: methods and prices (SSG page) |

**C11 `POST /internal/shipments`** (header `x-internal-api-key`)

```json
{ "orderId": "6660aa11bb22cc33dd44ee55", "userId": "665f1c2a3b4c5d6e7f809102", "methodCode": "EXPRESS",
  "address": { "fullName": "Test User", "line1": "12 Nile St", "city": "Cairo", "country": "EG", "phone": "+201000000000" } }
```
```json
201 (new) / 200 (already existed)
{ "id": "6663d4e5...", "orderId": "6660aa11bb22cc33dd44ee55", "trackingNumber": "TRK-20261220-7KQ2ZD",
  "status": "CREATED", "methodCode": "EXPRESS", "estimatedDelivery": "2026-12-22T12:00:00.000Z" }
```
Errors: `400` validation / unknown methodCode, `401` missing or wrong key.

**`PATCH /shipments/:id/status`** body `{"status":"in_transit","note":"Left Cairo hub"}` (status is case-insensitive)

```json
200 { "id": "6663d4e5...", "trackingNumber": "TRK-20261220-7KQ2ZD", "status": "IN_TRANSIT", "orderId": "...",
      "userId": "...", "methodCode": "EXPRESS", "address": { ... }, "estimatedDelivery": "...",
      "events": [ {"status":"CREATED","note":"Shipment created","at":"..."},
                  {"status":"PACKED","note":"","at":"..."},
                  {"status":"IN_TRANSIT","note":"Left Cairo hub","at":"..."} ],
      "createdAt": "...", "updatedAt": "..." }
```
Errors: `400` (ShipmentStatusPipe / note > 200), `401`, `403` (not admin), `404`, `409` (invalid transition), `502` (Order down; nothing changed).

**`GET /shipments/track/TRK-20261220-7KQ2ZD`**

```json
200 { "trackingNumber": "TRK-20261220-7KQ2ZD", "status": "IN_TRANSIT", "methodCode": "EXPRESS",
      "estimatedDelivery": "2026-12-22T12:00:00.000Z", "events": [ { "status": "CREATED", "note": "Shipment created", "at": "..." } ] }
```
`/shipments/track/abc` → `400` (TrackingNumberPipe). Unknown number → `404`.

**`GET /shipments/mine`** and **`GET /shipments`** → `{ "items": [ ...shipments ], "total": 3, "page": 1, "limit": 20 }`

**`GET /shipping/methods`**

```json
[ { "code": "PICKUP", "name": "Store pickup", "price": 0, "etaDays": 1 },
  { "code": "STANDARD", "name": "Standard delivery", "price": 50, "etaDays": 5 },
  { "code": "EXPRESS", "name": "Express delivery", "price": 120, "etaDays": 2 } ]
```

### 3.2 Support Chat Service — REST

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/chat/topics` | public | Help topics (ISR page) |
| POST | `/chat/conversations` | JWT | Open a conversation with its first message |
| GET | `/chat/conversations?status=&page=&limit=` | JWT | Customer: mine; admin: all |
| GET | `/chat/conversations/:id` | JWT owner/admin | Details + order snapshot |
| GET | `/chat/conversations/:id/messages?before=&limit=50` | JWT owner/admin | History (paginated backwards) |
| PATCH | `/chat/conversations/:id/assign` | JWT admin | Agent takes the conversation (REST twin of `agent_join`) |
| PATCH | `/chat/conversations/:id/close` | JWT owner/admin | Close (also emits `conversation_closed`) |

**`POST /chat/conversations`**

```json
{ "topicCode": "SHIPPING", "subject": "Where is my parcel?", "orderId": "6660aa11bb22cc33dd44ee55",
  "firstMessage": "Hi, it says <b>in transit</b> since Monday." }
```
```json
201 { "id": "6664e5f6...", "customerId": "665f...", "customerName": "Test User", "topicCode": "SHIPPING",
      "subject": "Where is my parcel?", "order": { "orderId": "6660aa11...", "status": "SHIPPED", "total": 619.98 },
      "status": "OPEN", "lastMessageAt": "2026-12-21T09:00:00.000Z", "createdAt": "...", "updatedAt": "..." }
```
The first message is saved as `Hi, it says in transit since Monday.` (HTML stripped). Errors: `400`, `401`, `403` (order not yours), `404` (order not found), `502` (Order down).

**`GET /chat/conversations/:id/messages`** → `{ "items": [ { "id", "conversationId", "senderId", "senderName", "senderRole", "text", "createdAt" } ], "limit": 50 }` (oldest first).

**`GET /chat/topics`** → `[ { "code": "ORDER_ISSUE", "title": "Problem with an order", "description": "..." }, ... ]`

### 3.3 Support Chat Service — WebSocket events (namespace `/support`)

Connect: `io('<gateway or chat URL>/support', { path: '/socket.io', auth: { token } })`. Every client → server event returns an **ack**.

| Direction | Event | Payload | Ack / result |
|---|---|---|---|
| client → server | `join_conversation` | `{ conversationId }` | `{ok:true, conversation, messages:[last 50]}` or `{ok:false, error}` |
| client → server | `send_message` | `{ conversationId, text }` | `{ok:true, message}`; room receives `message_received` |
| client → server | `typing` | `{ conversationId, isTyping }` | others in the room receive `user_typing` |
| client → server | `agent_join` (admin) | `{ conversationId }` | room receives `agent_joined`; status ASSIGNED |
| client → server | `close_conversation` | `{ conversationId }` | room receives `conversation_closed` |
| client → server | `leave_conversation` | `{ conversationId }` | leaves the room |
| server → room | `message_received` | `{ id, conversationId, senderId, senderName, senderRole, text, createdAt }` | |
| server → room (not sender) | `user_typing` | `{ conversationId, userId, name, isTyping }` | |
| server → room | `agent_joined` | `{ conversationId, agentId, agentName }` | |
| server → room | `conversation_closed` | `{ conversationId, closedBy: "agent" \| "customer" }` | |
| server → `agents` | `conversation_created` / `conversation_updated` / `new_customer_message` | `{ conversation }` / `{ conversation }` / `{ conversationId, text }` | updates the agent console |
| server → client | `exception` | `{ status: "error", message }` | from WsException (bad token, invalid payload) |

---

## 4. Database schemas

All collections use `timestamps: true` (`createdAt`, `updatedAt`), and JSON responses expose `id` instead of `_id`.

### shipping_db

**shipments**

| Field | Type | Rules |
|---|---|---|
| orderId | String | required, **unique** |
| userId | String | required |
| trackingNumber | String | required, **unique**, `TRK-YYYYMMDD-XXXXXX` |
| methodCode | String | required |
| address | `{fullName, line1, city, country, phone}` (all String) | required (sub-document) |
| status | String enum CREATED, PACKED, IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED | required, default CREATED |
| events | `[{status: enum, note: String, at: Date}]` | default `[]` |
| estimatedDelivery | Date | required |

Indexes: `{orderId: 1}` unique, `{trackingNumber: 1}` unique, `{userId: 1, createdAt: -1}`.

**shipping_methods**

| Field | Type | Rules |
|---|---|---|
| code | String | required, **unique** |
| name | String | required |
| price | Number | required, ≥ 0 (EGP) |
| etaDays | Number | required, ≥ 0 |

### chat_db

**conversations**

| Field | Type | Rules |
|---|---|---|
| customerId | String | required |
| customerName | String | required |
| agentId / agentName | String | optional |
| topicCode | String | required |
| subject | String | required, 3–120 chars |
| order | `{orderId: String, status: String, total: Number}` | optional snapshot |
| status | String enum OPEN, ASSIGNED, CLOSED | required, default OPEN |
| lastMessageAt | Date | required |

Indexes: `{customerId: 1}`, `{status: 1, lastMessageAt: -1}`.

**messages**

| Field | Type | Rules |
|---|---|---|
| conversationId | String | required |
| senderId | String | required |
| senderName | String | required |
| senderRole | String enum customer, agent | required |
| text | String | required, 1–1000 chars |

Index: `{conversationId: 1, createdAt: 1}`.

**topics**

| Field | Type | Rules |
|---|---|---|
| code | String | required, **unique** |
| title | String | required |
| description | String | required |

---

## 5. Real-time feature: live support chat with WebSockets (Socket.IO)

**What it does:** a customer on `/support/chat` starts a conversation and types. An admin on `/admin/support` sees the new conversation appear immediately, joins it, and both sides see each other's messages, "typing…" indicators and status changes instantly.

**Why WebSockets (and not the other four lab methods):**

- Chat is **two-way, low-latency and frequent**: both sides send and receive at any time.
- A WebSocket keeps **one full-duplex connection** open, so each message is a small frame and not a new HTTP request.
- Socket.IO adds **rooms** (one per conversation plus an `agents` room), **acknowledgements** and **automatic reconnection**.
- SSE is one-way (server → client), so sending would need separate POSTs. Short and long polling add delay and many requests. Webhooks are server-to-server and cannot reach a browser.

**Event flow:**

```mermaid
sequenceDiagram
  participant C as Customer browser
  participant S as chat-service (ChatGateway)
  participant DB as chat_db
  participant A as Agent browser
  C->>S: connect /support (auth.token)
  A->>S: connect /support (auth.token) → joins room "agents"
  C->>S: POST /chat/conversations (REST)
  S->>DB: save conversation + first message
  S-->>A: conversation_created (room agents)
  C->>S: join_conversation → ack {conversation, messages}
  A->>S: agent_join
  S->>DB: status ASSIGNED
  S-->>C: agent_joined (room conv:id)
  C->>S: typing {isTyping:true}
  S-->>A: user_typing
  C->>S: send_message "<b>hi</b>"
  Note over S: WsJwtGuard → ValidationPipe → SanitizeMessagePipe ("hi")
  S->>DB: save message (FIRST)
  S-->>C: message_received
  S-->>A: message_received + new_customer_message
  A->>S: send_message (agent)
  S-->>C: message_received
  S->>S: C12 SUPPORT_REPLY to notification-service (fire-and-forget)
  A->>S: close_conversation
  S->>DB: status CLOSED
  S-->>C: conversation_closed
```

1. The client connects with `io(WS_URL + '/support', { path: '/socket.io', auth: { token } })`. `handleConnection` verifies the JWT with `JwtService`. If the token is invalid, the server emits `exception` and disconnects. Admins auto-join `agents`.
2. The customer creates a conversation through REST, and `ChatController` asks `ChatGateway` to emit `conversation_created` to `agents`.
3. `join_conversation` runs the access check, then `client.join('conv:'+id)`, and the ack contains the last 50 messages.
4. `agent_join` (admin only) saves status ASSIGNED, then `agent_joined` goes to the room.
5. `send_message` passes `WsJwtGuard` → `ValidationPipe` → `SanitizeMessagePipe`, is saved in `messages`, and then `message_received` goes to the room. An agent message also sends a C12 `SUPPORT_REPLY` notification.
6. `typing` is relayed to the others in the room. `close_conversation` sets status CLOSED and sends `conversation_closed`.

**Through the gateway:** the gateway proxies `/socket.io` (WebSocket upgrade) to chat-service. Fallback (decision D7): set `NEXT_PUBLIC_WS_URL` to the chat-service URL directly. My `CORS_ORIGIN` allows the Vercel domain.

**How to test it (step by step):**

1. Browser A: log in as a customer and open `/support/chat`. Browser B (incognito): log in as admin and open `/admin/support`.
2. In A, start a conversation. It appears instantly in B under "Waiting". In B, click it and press **Join**. A shows "Support Admin joined the conversation".
3. Type in A and B shows "Test User is typing…". Send a message and B receives it immediately. Reply from B: A receives it and the notification bell shows "Support replied". **Screenshot side by side.**
4. DevTools → Network → WS → the `socket.io` connection → Messages tab shows the frames. **Screenshot.**
5. Forbidden join: in the console of a third customer's page, `socket.emit('join_conversation', {conversationId:'<A's id>'}, console.log)` returns `{ok:false, error:'Forbidden'}`.
6. Send `<b>hi</b>`, which is saved and shown as `hi`. Send only spaces and nothing is saved.
7. Refresh A: the history reloads from MongoDB.
8. Close the conversation. The input is disabled on both sides, and a new `send_message` returns `Conversation is closed`.

---

## 6. Next.js pages

| URL | File | Method | Reason |
|---|---|---|---|
| `/support/chat` | `frontend/app/(retaj)/support/chat/page.tsx` | **CSR** (`'use client'`, data in `useEffect` with `clientFetch`) | A WebSocket only exists in the browser, and the page is fully interactive and private |
| `/admin/support` | `frontend/app/(retaj)/admin/support/page.tsx` | **CSR** | Same reason; admin only (shows a 403 message otherwise) |
| `/track/[trackingNo]` | `frontend/app/(retaj)/track/[trackingNo]/page.tsx` | **SSR** (`dynamic = 'force-dynamic'`, `serverFetch`) | Status changes at any time and every tracking number is different, so it is rendered fresh on each request |
| `/shipping-info` | `frontend/app/(retaj)/shipping-info/page.tsx` | **SSG** (`dynamic = 'force-static'`, `cache: 'force-cache'`) | Methods and prices change only with a new release, so it is built once |
| `/support` | `frontend/app/(retaj)/support/page.tsx` | **ISR** (`revalidate = 3600`) | Public and rarely changes, but topics can be updated without a redeploy (hourly regeneration) |

Components in `frontend/components/retaj/`: `useSupportSocket.ts` (Socket.IO hook), `ChatWindow.tsx`, `ConversationList.tsx`, `TrackingTimeline.tsx` (server component), `TrackForm.tsx`, `types.ts`, `nav-links.ts` (Support, Track order, Shipping, Support console for admins). `/track/search` shows only the lookup form (the navbar link).

`npm run build` output for my routes:

```
├ ○ /admin/support                       1.45 kB         124 kB
├ ○ /shipping-info                         171 B         106 kB
├ ○ /support                               171 B         106 kB          1h      1y
├ ○ /support/chat                        1.77 kB         124 kB
└ ƒ /track/[trackingNo]                    632 B         103 kB
○ (Static) prerendered as static content    ƒ (Dynamic) server-rendered on demand
```

(The two CSR pages are a static HTML shell; their data is fetched in the browser.)

---

## 7. NestJS components

### Shipping Service (`services/shipping-service/src/`)

| Component | Class | File |
|---|---|---|
| Module | `ShipmentsModule` | `shipments/shipments.module.ts` |
| Module | `ShippingMethodsModule` | `shipping-methods/shipping-methods.module.ts` |
| Controller | `ShipmentsController` | `shipments/shipments.controller.ts` |
| Controller | `InternalShipmentsController` | `shipments/internal-shipments.controller.ts` |
| Controller | `ShippingMethodsController` | `shipping-methods/shipping-methods.controller.ts` |
| Service | `ShipmentsService` | `shipments/shipments.service.ts` |
| Service | `ShippingMethodsService` (seeds methods in `onModuleInit`) | `shipping-methods/shipping-methods.service.ts` |
| Service (client) | `OrderClient` (C9) | `shipments/clients/order.client.ts` |
| Service (client) | `NotificationClient` (C12) | `shipments/clients/notification.client.ts` |
| DTO | `CreateShipmentDto` | `shipments/dto/create-shipment.dto.ts` |
| DTO | `AddressDto` | `shipments/dto/address.dto.ts` |
| DTO | `UpdateShipmentStatusDto` | `shipments/dto/update-shipment-status.dto.ts` |
| DTO | `ListShipmentsQueryDto` | `shipments/dto/list-shipments-query.dto.ts` |
| Pipe (custom) | `ShipmentStatusPipe` on `@Body('status')` | `shipments/pipes/shipment-status.pipe.ts` |
| Pipe (custom) | `TrackingNumberPipe` on `:trackingNumber` | `shipments/pipes/tracking-number.pipe.ts` |
| Interceptor (custom) | `TimingInterceptor` (`X-Response-Time`) | `shipments/interceptors/timing.interceptor.ts` |
| Guard (custom) | `RolesGuard` + `@Roles()` | `shipments/guards/roles.guard.ts`, `roles.decorator.ts` |
| Guard (custom) | `InternalApiKeyGuard` (`timingSafeEqual`) | `shipments/guards/internal-api-key.guard.ts` |
| Guard (base) | `JwtAuthGuard` | `common/auth/jwt-auth.guard.ts` |
| Constants | status enum + transition map `NEXT_STATUS` | `shipments/constants/shipment-status.ts` |

### Support Chat Service (`services/chat-service/src/chat/`)

| Component | Class | File |
|---|---|---|
| Module | `ChatModule` | `chat.module.ts` |
| Controller | `ChatController` (REST) | `chat.controller.ts` |
| Gateway | `ChatGateway` (WebSocket entry point) | `chat.gateway.ts` |
| Service | `ChatService` (seeds topics in `onModuleInit`) | `chat.service.ts` |
| Service (client) | `OrderClient` (C8) | `clients/order.client.ts` |
| Service (client) | `NotificationClient` (C12) | `clients/notification.client.ts` |
| DTO | `CreateConversationDto` | `dto/create-conversation.dto.ts` |
| DTO | `SendMessageDto` | `dto/send-message.dto.ts` |
| DTO | `JoinConversationDto`, `TypingDto` | `dto/join-conversation.dto.ts` |
| DTO | `MessagesQueryDto`, `ListConversationsQueryDto` | `dto/messages-query.dto.ts` |
| Pipe (custom) | `SanitizeMessagePipe` (WebSocket `send_message` body) + `HttpSanitizeMessagePipe` (REST `firstMessage`) | `pipes/sanitize-message.pipe.ts` |
| Interceptor (custom) | `LoggingInterceptor` | `interceptors/logging.interceptor.ts` |
| Guard (custom) | `WsJwtGuard` (every `@SubscribeMessage`) | `guards/ws-jwt.guard.ts` |
| Guard (custom) | `RolesGuard` + `@Roles()` | `guards/roles.guard.ts`, `roles.decorator.ts` |
| Guard (base) | `JwtAuthGuard` | `../common/auth/jwt-auth.guard.ts` |

Why two sanitize classes: a pipe cannot tell whether it runs for HTTP or WebSocket, and the two need different errors (`WsException` vs `BadRequestException`). The cleaning logic (`sanitizeText`) is shared, and only `fail()` is overridden.

Why there is no circular dependency: `ChatController` depends on `ChatService` and `ChatGateway`. `ChatGateway` depends on `ChatService`. `ChatService` depends on neither, so no `forwardRef` is needed.

---

## 8. Integration

| Contract | Direction | Endpoint | Payload | On failure |
|---|---|---|---|---|
| **C11** | Order (Reham) → my Shipping | `POST /internal/shipments` | `{orderId, userId, methodCode, address}` | I return `400` (validation/unknown method) or `401` (key). Idempotent: a retry returns `200` with the same shipment |
| **C13** | Order (Reham) → my Shipping | `GET /shipping/methods` | — | public, no external dependency |
| **C9** | my Shipping → Order (Reham) | `PATCH /internal/orders/:id/status` | `{status: "SHIPPED" \| "DELIVERED", shipmentId}` | timeout (5 s) / 5xx → **502 `Order service unavailable`, shipment not changed**; Order's 404/409 are passed on |
| **C8** | my Chat → Order (Reham) | `GET /internal/orders/:id` | — | 404 → `404 Order not found`; timeout/5xx → `502`; conversation not created |
| **C12** | my Shipping and Chat → Notification (Zain) | `POST /internal/notifications` | `{audience:"user", userId, type: SHIPMENT_UPDATED \| SUPPORT_REPLY, title, message, link}` | **fire-and-forget**: logged as a warning and ignored; the status change / message still succeeds |

Every `/internal/*` call sends `x-internal-api-key: <INTERNAL_API_KEY>` and uses the `ORDER_SERVICE_URL` / `NOTIFICATION_SERVICE_URL` environment variables (the mock server at `http://localhost:4999` during development, the real services after integration day).

**What happens when a teammate service is down**

- Order down while an admin moves PACKED → IN_TRANSIT (or → DELIVERED): `502`, and the shipment stays PACKED. The admin retries later.
- Order down while a customer opens a conversation **with** an order id: `502`, nothing is saved. Without an order id the chat works normally.
- Notification down: everything works, and only the bell notification is missing (a warning is logged).

**Message to Reham (C11 / C8 / C9):**

> Hi Reham! Shipping C11 is ready: `POST {SHIPPING_SERVICE_URL}/internal/shipments` with header `x-internal-api-key` and body `{ "orderId", "userId", "methodCode": "STANDARD"|"EXPRESS"|"PICKUP", "address": { "fullName", "line1", "city", "country", "phone" } }` (phone = 8–15 digits, optional `+`). Response `201 { id, orderId, trackingNumber, status: "CREATED", methodCode, estimatedDelivery }`. If you call it again for the same orderId (e.g. a webhook retry) you get `200` with the **same** shipment, so retries are safe. `400` = validation or unknown methodCode, `401` = wrong key. C13 `GET /shipping/methods` is public. From you I need C9 `PATCH /internal/orders/:id/status` accepting `{status: "SHIPPED"|"DELIVERED", shipmentId}` and answering `200 {id, status}` (409 on invalid transition), and C8 `GET /internal/orders/:id` returning `{id, userId, status, total, ...}` with `404` if missing.

---

## 9. Deployment

Everything is deployed and reachable online. Users open **one link**, the website; the website talks only to the API Gateway, and the gateway forwards each request to the right service.

| Component | Platform | Live URL |
|---|---|---|
| **Shipping Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-shipping.onrender.com — health: https://cs425am-shipping.onrender.com/health |
| **Support Chat Service** (mine) | Render, free web service (Frankfurt) | https://cs425am-chat.onrender.com — health: https://cs425am-chat.onrender.com/health |
| Frontend (shared) | Vercel | https://cs425am-shop.vercel.app |
| API Gateway (shared) | Render | https://cs425am-gateway.onrender.com — all services: https://cs425am-gateway.onrender.com/health/all |
| Auth Service (shared) | Render | https://cs425am-auth.onrender.com |
| Databases | MongoDB Atlas, cluster `cs425-cluster` (login `retaj`) | `shipping_db`, `chat_db` |

**How it is deployed.** The repository root contains `render.yaml` (a Render *Blueprint*). It creates all services in one step from the `main` branch, and every merge into `main` redeploys automatically (Vercel does the same for the frontend). Settings for my services:

| Setting | Shipping Service | Support Chat Service |
|---|---|---|
| Root Directory | `services/shipping-service` | `services/chat-service` |
| Build Command | `npm ci --include=dev && npm run build` | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:prod` | `npm run start:prod` |
| Health Check Path | `/health` | `/health` |

`--include=dev` is needed because `NODE_ENV=production` would otherwise skip the Nest CLI that the build uses. `PORT` is not set: Render provides it.

**Environment variable names** (values are never committed):

- **Shipping Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `ORDER_SERVICE_URL`, `NOTIFICATION_SERVICE_URL`
- **Support Chat Service**: `NODE_ENV`, `NODE_VERSION`, `MONGODB_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `ORDER_SERVICE_URL`, `NOTIFICATION_SERVICE_URL`, `CORS_ORIGIN`
- **Frontend (Vercel)**: `NEXT_PUBLIC_API_URL`, `API_URL`, `NEXT_PUBLIC_WS_URL`

`JWT_SECRET`, `INTERNAL_API_KEY` and `PAYMENT_WEBHOOK_SECRET` are generated once by Render in the shared environment group `cs425-shared`, so every service gets the same value and nobody has to type or share them. `MONGODB_URI` was entered privately in the Render dashboard. The `*_SERVICE_URL` values are the public Render URLs above.

`CORS_ORIGIN` of chat-service = `https://cs425am-shop.vercel.app` (the Vercel site), so the browser may open the Socket.IO connection. The browser connects through the gateway: `https://cs425am-gateway.onrender.com` with path `/socket.io` and namespace `/support`.

> Free Render services sleep after 15 minutes without traffic. Before a demo, open the gateway `/health/all` link and wait about a minute until every service shows `"up"`.

Live health checks (screenshots from the deployed services):

![health-shipping](screenshots/retaj/health-shipping.png)
![health-chat](screenshots/retaj/health-chat.png)

---

## 10. Run & test locally

```bash
# 1. once: set the Atlas password (from Abdelrahman, privately) for both services
npm run db:password -- retaj
# then put JWT_SECRET and INTERNAL_API_KEY in services/shipping-service/.env and services/chat-service/.env

# 2. mock server for Order and Notification (another terminal)
cd mocks && npm install && MOCK_USER_ID=<my user id> npm start     # PowerShell: $env:MOCK_USER_ID="..."; npm start

# 3. my services
cd services/shipping-service && npm install && npm run start:dev     # http://localhost:4030/health
cd services/chat-service     && npm install && npm run start:dev     # http://localhost:4031/health

# 4. auth-service + gateway (to get tokens and use /api)
cd services/auth-service && npm install && npm run start:dev
cd gateway && npm install && npm run start:dev

# 5. frontend
cd frontend && npm install && npm run dev                             # http://localhost:3000

# 6. tests
cd services/shipping-service && npm test      # 55 tests
cd services/chat-service && npm test          # 56 tests
```

`.env` names to fill: see section 9. `requests.http` in each service has one request per endpoint, including requests that should fail (`### expect 400/401/403/404/409`).

**Screenshots** (put them in `docs/individual/screenshots/retaj/`):

![health shipping](screenshots/retaj/health-shipping.png)
![health chat](screenshots/retaj/health-chat.png)
![C11 create shipment 201 + idempotent 200](screenshots/retaj/c11-create.png)
![status transition 409](screenshots/retaj/status-409.png)
![tracking page SSR](screenshots/retaj/page-track.png)
![shipping info SSG](screenshots/retaj/page-shipping-info.png)
![support ISR](screenshots/retaj/page-support.png)
![live chat side by side](screenshots/retaj/chat-side-by-side.png)
![WebSocket frames in DevTools](screenshots/retaj/ws-frames.png)
![agent console](screenshots/retaj/page-admin-support.png)
![npm run build route table](screenshots/retaj/build-output.png)
![Atlas collections](screenshots/retaj/atlas-collections.png)

Screenshots I need to take: each service's `/health` on the **live** URL; 2–3 endpoint calls per service (C11 201 + 200, PATCH status 200 + 409, tracking 200 + 400, POST conversation 201, topics); the live chat in two windows side by side; WS frames in DevTools; each of my 4 pages (5 URLs); the `npm run build` route table; my collections in MongoDB Atlas.

---

## TODO before submission

- Take the remaining screenshots from the **live** site (they need a logged-in user or a real order): `c11-create.png`, `status-409.png`, `page-track.png` (with a real tracking number), `chat-side-by-side.png`, `ws-frames.png`, `page-admin-support.png`, `build-output.png`, `atlas-collections.png`.
- **Phone format (with Reham):** C11 accepts only `+` and 8–15 digits; agree with Reham that checkout sends the phone in this form, otherwise a paid order gets no shipment.
- Optional: an admin page to move a shipment to the next status (today only `PATCH /shipments/:id/status` via `requests.http`).
- Export this file to PDF for submission.
