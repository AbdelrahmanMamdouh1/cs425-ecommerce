# Authentication Service (`auth-service`) — shared, owner Abdelrahman

Port 4001 · database `auth_db`. Endpoints: `POST /auth/register`, `POST /auth/login` → `{ accessToken, user }`, `GET /auth/me`.
Tokens are HS256 JWTs signed with `JWT_SECRET` and payload `{ sub, email, name, role }`. Every other service verifies them locally.
An admin account is created at start-up from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
