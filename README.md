# CS425 E-commerce — Service-Oriented Architecture Team Project

NestJS microservices behind an API Gateway, a shared Authentication Service and a Next.js frontend.
Each service has its **own MongoDB database**. Team documentation and individual task sheets are the PDFs
distributed by Abdelrahman; AI-agent prompts are in [`docs/agent-prompts/`](docs/agent-prompts/).

| Folder | What | Owner | Port | Database |
|---|---|---|---|---|
| `frontend/` | Next.js app (shared shell + one route group per student) | shared — Abdelrahman | 3000 | — |
| `gateway/` | API Gateway | shared — Abdelrahman | 4000 | — |
| `services/auth-service` | Authentication | shared — Abdelrahman | 4001 | auth_db |
| `services/catalog-service` | Catalog | Abdelrahman | 4010 | catalog_db |
| `services/inventory-service` | Inventory (long polling) | Abdelrahman | 4011 | inventory_db |
| `services/order-service` | Orders | Reham | 4020 | order_db |
| `services/payment-service` | Payments (webhooks) | Reham | 4021 | payment_db |
| `services/shipping-service` | Shipping | Retaj | 4030 | shipping_db |
| `services/chat-service` | Support chat (WebSockets) | Retaj | 4031 | chat_db |
| `services/review-service` | Reviews (SSE) | Ziad | 4040 | review_db |
| `services/wishlist-service` | Wishlist | Ziad | 4041 | wishlist_db |
| `services/cart-service` | Cart | Zain | 4050 | cart_db |
| `services/notification-service` | Notifications (short polling) | Zain | 4051 | notification_db |
| `mocks/` | Mock server for every internal contract | shared — Abdelrahman | 4999 | — |

## Requirements

Node.js 22 LTS or newer and Git. Databases live on MongoDB Atlas (cluster `cs425-cluster`): every service's `.env.example` already points at its **own** database with its owner's login; only the password is missing. Optional: Docker for a local MongoDB.

## First run

```bash
git clone https://github.com/<owner>/cs425-ecommerce.git
cd cs425-ecommerce
git checkout develop

npm run setup:env                 # creates .env files from every .env.example (never overwrites)
npm run db:password -- <your-login>  # abdelrahman|reham|retaj|ziad|zain — paste your Atlas password (hidden)
# Then, in the .env files you use, set the shared
# JWT_SECRET and INTERNAL_API_KEY (all from Abdelrahman, privately).
# No Atlas access from your network? docker compose up -d mongo and use the commented local MONGODB_URI line.

# install only what you need (faster), e.g. for Zain:
npm run install:all -- --only=mocks,gateway,auth,cart,notification,frontend
# ...or everything:
npm run install:all
```

## Run

```bash
# only what you need (example: Zain)
npm run dev:all -- --only=mocks,gateway,auth,cart,notification,frontend
# everything
npm run dev:all
# check what is running
npm run health
```

Or run one project by hand: `cd services/cart-service && npm run start:dev`.

Open http://localhost:3000 (frontend), http://localhost:4000/health/all (gateway + every service).
Register on the site, or use `services/auth-service/requests.http`. The admin account is `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `services/auth-service/.env`.

## Working in parallel: the mock server

During development every teammate URL in your `.env` (e.g. `CATALOG_SERVICE_URL`) points at the mock server
`http://localhost:4999`, which answers every internal contract (C1–C13) in [`docs/contracts/`](docs/contracts/).
On integration day, replace those URLs with the real local ports from the table above. **Only URLs change, never code.**

```bash
cd mocks && MOCK_USER_ID=<your user id> npm start     # MOCK_FAIL=catalog,cart → those answer 503
npm test                                              # self-test of the mock (all contracts)
```

## How requests flow

Browser → `frontend` → `gateway` `/api/<path>` → owning service `/<path>` → its own database.
Services call each other **directly** (not through the gateway) on `/internal/*` routes with the header
`x-internal-api-key`; the gateway returns 404 for any `/internal/` path.

## Rules (summary — details in AGENTS.md and your task PDF)

- Work only in your own folders; shared files are changed only by Abdelrahman.
- Branches: `main` (deployed, protected) ← `develop` (team, protected) ← `feature/...` (yours). Pull requests target `develop`.
- Commit small and often from your own GitHub account. Never commit `.env` files.
- Every service: all NestJS building blocks (module, controller, service, DTO, pipe, interceptor, guard), written by its owner.
- Every student: CSR, SSR, SSG and ISR pages in `frontend/app/(<name>)/`.

## Useful files

- `AGENTS.md` — rules for humans and AI coding agents
- `docs/contracts/` — every service-to-service API (source of truth)
- `docs/deployment.md` — live URLs (filled during deployment)
- `docs/individual/` — each student's documentation
- `services/*/requests.http` — runnable API examples (VS Code "REST Client" extension)
