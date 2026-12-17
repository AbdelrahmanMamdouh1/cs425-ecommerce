# AGENTS.md — rules for AI coding agents (and humans) in this repository

You are helping ONE student of a five-person CS425 team. The student tells you who they are and which
services are theirs (Prompt 0 in their task sheet). Follow every rule below in every step.

## 1. Ownership — only touch the student's folders

| Owner | Services | Frontend |
|---|---|---|
| Abdelrahman (leader) | `services/catalog-service`, `services/inventory-service` + shared: `gateway/`, `services/auth-service/`, `mocks/`, `frontend/app/layout.tsx`, `frontend/app/page.tsx`, `frontend/app/login`, `frontend/app/register`, `frontend/lib/**`, `frontend/components/shared/**`, `docs/contracts/**`, `AGENTS.md`, `README.md`, `scripts/**` | `app/(abdelrahman)/`, `components/abdelrahman/` |
| Reham | `services/order-service`, `services/payment-service` | `app/(reham)/`, `components/reham/` |
| Retaj | `services/shipping-service`, `services/chat-service` | `app/(retaj)/`, `components/retaj/` |
| Ziad | `services/review-service`, `services/wishlist-service` | `app/(ziad)/`, `components/ziad/` |
| Zain | `services/cart-service`, `services/notification-service` | `app/(zain)/`, `components/zain/` |

Everyone may also write in `docs/individual/`.

Inside each service, these BASE files must **not** be modified: `src/main.ts`, `src/common/**`, `src/health/**`,
`tsconfig*.json`, `nest-cli.json`. The owner MAY modify: `src/app.module.ts` (only to import their modules),
`src/config/env.validation.ts`, `.env.example`, `requests.http`, `package.json` (dependencies — ask first).

If a change outside the student's folders seems necessary: **stop** and explain what and why, so the student can ask Abdelrahman.

## 2. Git — never commit for the student

Do not run `git commit`, `git push`, `git merge`, `git rebase` or `git reset`. The student reviews, tests and commits.
After each step, give: the changed files, how to test them with `requests.http`, and a Conventional Commit message
(`feat(cart): add item endpoint`).

## 3. Service-to-service communication

- Only the contracts in `docs/contracts/` exist. Never invent another service's endpoint or fields.
- Use the `*_SERVICE_URL` environment variables. During development they point at the mock server
  (`mocks/`, http://localhost:4999). **Never write mock-specific code**: only URLs change on integration day.
- Every call to `/internal/*` sends the header `x-internal-api-key: <INTERNAL_API_KEY>`.
- Use `HttpService` from `@nestjs/axios` (HttpModule with `timeout: 5000`) in a class in `src/<feature>/clients/<teammate>.client.ts`.
- Errors: provider 404/409 → the matching Nest exception with the provider's message; timeouts and 5xx →
  `BadGatewayException('<Service> service unavailable')`. Calls to Notification (C12) are fire-and-forget: catch, log, continue.

## 4. Standard pieces every owner writes in their OWN service

- **InternalApiKeyGuard** (for `/internal/*` controllers): read header `x-internal-api-key`, compare with
  `ConfigService.get('INTERNAL_API_KEY')` using `crypto.timingSafeEqual` (handle different lengths → reject),
  throw `UnauthorizedException('Invalid internal API key')`.
- **RolesGuard** + `@Roles('admin')` decorator (`SetMetadata` + `Reflector`), used after `JwtAuthGuard`; throw `ForbiddenException`.
- **At least one custom pipe, one custom interceptor and one custom guard per service** (besides the base
  `JwtAuthGuard` and global `ValidationPipe`). These are graded per student — never import them from another service.

## 5. Conventions

- TypeScript strict; `async/await`; kebab-case file names (`cart-item.dto.ts`, `roles.guard.ts`).
- One feature folder per resource: `module`, `controller`, `service`, `dto/`, `schemas/`, `guards/`, `pipes/`, `interceptors/`, `clients/`, `constants/`.
- Every POST/PATCH/PUT body has a DTO with `class-validator` decorators.
- Mongoose: `@Schema({ timestamps: true })`; documents serialize with `id` (not `_id`) automatically (base plugin).
- Errors: throw Nest exceptions; the base filter returns `{ statusCode, error, message, path, timestamp }`
  (extra fields such as `productId` in `new ConflictException({ message, productId })` are kept).
- Responses are plain JSON resources. Lists: `{ items, total, page, limit }`.
- Get the user with `@UseGuards(JwtAuthGuard)` + `@CurrentUser() user: JwtPayload` (`user.sub`, `user.role`, `user.name`).
  Never trust a user id from the request body.
- Declare static routes (`/stats`, `/mine`, `/read-all`) BEFORE parameter routes (`/:id`).
- Never log passwords, tokens or the internal key. Never hard-code URLs, secrets or ports.

## 6. Frontend (Next.js App Router)

Helpers (base, do not modify):

- `lib/api.ts` → `clientFetch(path, init)` for **client** components (adds the token), `API_URL`, `WS_URL`, `ApiError`.
- `lib/server-api.ts` → `serverFetch(path, init)` for **SSR** server components (forwards the token cookie, no cache), `SERVER_API_URL`.
- `lib/auth.ts` → client: `getToken()`, `getUser()`, `saveToken()`, `logout()`, `decodeToken()`.
- `lib/server-auth.ts` → server: `getServerUser()`, `requireUser({ admin? })` (redirects to /login).

Rendering methods — every page must declare its method explicitly and start with a comment `// Rendering: X — because ...`:

| Method | How |
|---|---|
| CSR | `'use client'` page; load data in `useEffect` with `clientFetch` |
| SSR | server component; `export const dynamic = 'force-dynamic'`; `await serverFetch(...)` |
| SSG | server component; `export const dynamic = 'force-static'`; `fetch(\`${SERVER_API_URL}/...\`, { cache: 'force-cache' })` inside try/catch with an empty state |
| ISR | server component; `export const revalidate = <seconds>`; `fetch(\`${SERVER_API_URL}/...\`, { next: { revalidate: <seconds> } })` in try/catch; dynamic segments: `generateStaticParams()` + `export const dynamicParams = true` |

Do not call `serverFetch` or `requireUser` in SSG/ISR pages (they read cookies → the page becomes dynamic).
In Next.js 15, `params` and `searchParams` of pages are Promises: `const { id } = await params;`.
Pages go in `app/(<name>)/<url>/page.tsx`; components in `components/<name>/`; navbar links in `components/<name>/nav-links.ts`.

## 7. Before saying a step is done

Run `npm run build` (and `npm test`) in the service folder and fix all errors; for the frontend run `npm run build` in `frontend/`.
Explain the code simply: the student must be able to explain every line in the project discussion.
