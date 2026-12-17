# Notification Service (`notification-service`)

**Owner:** Zain Salem · **Port:** 4051 · **Database:** `notification_db`

Your task sheet (PDF) describes this service completely: endpoints, schemas, rules and the agent prompts.

```bash
cp .env.example .env      # fill in the values (ask Abdelrahman for the secrets)
npm install
npm run start:dev         # http://localhost:4051/health
npm test
```

Base files you must **not** modify: `src/main.ts`, `src/common/**`, `src/health/**`, `tsconfig*.json`, `nest-cli.json`.
Files you **may** modify: `src/app.module.ts` (import your modules), `src/config/env.validation.ts`, `.env.example`, `requests.http`, `package.json` (dependencies).
Create everything else in your own feature folder(s) under `src/`.
