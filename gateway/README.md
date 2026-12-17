# API Gateway — shared, owner Abdelrahman

Port 4000. `/api/<path>` → owning service `<path>` (the `/api` prefix is removed). `/socket.io` → chat-service (WebSocket).
Any path containing `/internal/` returns 404. `GET /health` (gateway) and `GET /health/all` (every service; wakes sleeping Render services).
Route table: `src/routes.ts`.
