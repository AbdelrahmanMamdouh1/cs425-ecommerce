# Deployment — live URLs

Filled in by Abdelrahman during deployment. Every student copies their rows into their own documentation (section 9).

| Component | Owner | Platform | URL | Health |
|---|---|---|---|---|
| Frontend | shared | Vercel | | |
| API Gateway | shared | Render | | /health, /health/all |
| auth-service | shared | Render | | /health |
| catalog-service | Abdelrahman | Render | | /health |
| inventory-service | Abdelrahman | Render | | /health |
| order-service | Reham | Render | | /health |
| payment-service | Reham | Render | | /health |
| shipping-service | Retaj | Render | | /health |
| chat-service | Retaj | Render | | /health |
| review-service | Ziad | Render | | /health |
| wishlist-service | Ziad | Render | | /health |
| cart-service | Zain | Render | | /health |
| notification-service | Zain | Render | | /health |
| MongoDB | shared | MongoDB Atlas (free cluster) | (never commit the URI) | |

Render settings for every service: Root Directory `services/<name>-service` (gateway: `gateway`), Build Command
`npm ci --include=dev && npm run build` (the Nest CLI is a devDependency; with `NODE_ENV=production` a plain `npm ci`
skips it and the build fails), Start Command `npm run start:prod`, Health Check Path `/health`, instance type Free,
environment variable `NODE_VERSION=22`. Do not set `PORT` (Render sets it).
Before a demo open `<gateway>/health/all` and wait until every service is up (cold start ≈ 1 minute each).
