// MOCK SERVER — shared, owner Abdelrahman. Zero dependencies (plain Node.js 22).
// Answers every internal contract C1–C13 from docs/contracts/ with fixed data, so every student can
// build and test against teammates' APIs before those services exist.
//
//   cd mocks && npm start                                  → http://localhost:4999
//   MOCK_USER_ID=<your user id> npm start                  → mocked orders belong to you
//   MOCK_FAIL=catalog,cart npm start                       → those services answer 503 (test your 502 handling)
//   PORT=4999 INTERNAL_API_KEY=... (or put them in mocks/.env)
import http from 'node:http';
import { randomUUID, randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

// ── tiny .env loader (mocks/.env is optional) ─────────────────────────────────
const envFile = join(here, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT ?? 4999);
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY ?? 'change-me-internal-key';
const MOCK_USER_ID = process.env.MOCK_USER_ID ?? '665f1c2ab3d4e5f6a7b8c9d0';
const FAIL = new Set((process.env.MOCK_FAIL ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
const data = JSON.parse(readFileSync(join(here, 'data.json'), 'utf8'));
const NOT_FOUND_ID = '000000000000000000000000';

// ── helpers ───────────────────────────────────────────────────────────────────
const send = (res, status, body) => {
  if (status === 204) { res.writeHead(204); return res.end(); }
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const error = (res, status, message, extra = {}) =>
  send(res, status, { statusCode: status, error: http.STATUS_CODES[status], message, ...extra, timestamp: new Date().toISOString() });
const readBody = (req) =>
  new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({ __invalid: true }); } });
  });
const productView = (p) => ({ id: p.id, name: p.name, slug: p.slug, price: p.price, images: p.images, categoryId: p.categoryId, isActive: p.isActive });
const findProduct = (id) => data.products.find((p) => p.id === id);
const cartItems = () => data.cart.items.map((i) => ({ ...i }));
const round2 = (n) => Math.round(n * 100) / 100;
const trackingNumber = () => {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const suffix = Array.from(randomBytes(6), (b) => chars[b % chars.length]).join('');
  return `TRK-${d}-${suffix}`;
};

// ── routes: [method, regex, service name (for MOCK_FAIL), internal?, handler] ─
const routes = [
  // C1 — Catalog: GET /products/:id (public)
  ['GET', /^\/products\/([^/]+)$/, 'catalog', false, (req, res, [id]) => {
    const p = findProduct(id);
    return p ? send(res, 200, productView(p)) : error(res, 404, 'Product not found');
  }],
  // Catalog list (public) — used by seed scripts
  ['GET', /^\/products$/, 'catalog', false, (req, res) => {
    const items = data.products.filter((p) => p.isActive).map(productView);
    return send(res, 200, { items, total: items.length, page: 1, limit: 50 });
  }],
  // C2 — Catalog batch
  ['POST', /^\/internal\/products\/batch$/, 'catalog', true, async (req, res) => {
    const body = await readBody(req);
    if (!Array.isArray(body.ids)) return error(res, 400, ['ids must be an array']);
    const out = body.ids.map(findProduct).filter(Boolean)
      .map((p) => ({ id: p.id, name: p.name, price: p.price, image: p.images[0] ?? null, isActive: p.isActive }));
    return send(res, 200, out);
  }],
  // C3 — Cart for checkout
  ['GET', /^\/internal\/cart\/([^/]+)$/, 'cart', true, (req, res, [userId]) => {
    const items = cartItems();
    return send(res, 200, { userId, items, subtotal: round2(items.reduce((s, i) => s + i.price * i.quantity, 0)) });
  }],
  // C4 — Clear cart
  ['DELETE', /^\/internal\/cart\/([^/]+)$/, 'cart', true, (req, res) => send(res, 204)],
  // C5 — Reserve stock (quantity > 50 → 409)
  ['POST', /^\/internal\/reservations$/, 'inventory', true, async (req, res) => {
    const body = await readBody(req);
    if (!body.orderId || !Array.isArray(body.items) || body.items.length === 0) {
      return error(res, 400, ['orderId and items are required']);
    }
    const tooMany = body.items.find((i) => Number(i.quantity) > 50);
    if (tooMany) {
      return error(res, 409, `Insufficient stock for product ${tooMany.productId}`, { productId: tooMany.productId });
    }
    return send(res, 201, { orderId: body.orderId, status: 'RESERVED', items: body.items });
  }],
  // C6 / C7 — Commit / release
  ['POST', /^\/internal\/reservations\/([^/]+)\/commit$/, 'inventory', true, (req, res, [orderId]) =>
    send(res, 200, { orderId, status: 'COMMITTED' })],
  ['POST', /^\/internal\/reservations\/([^/]+)\/release$/, 'inventory', true, (req, res, [orderId]) =>
    send(res, 200, { orderId, status: 'RELEASED' })],
  // C8 — Order for Payment / Chat
  ['GET', /^\/internal\/orders\/([^/]+)$/, 'order', true, (req, res, [id]) => {
    if (id === NOT_FOUND_ID) return error(res, 404, 'Order not found');
    const items = cartItems().map(({ productId, name, price, quantity }) => ({ productId, name, price, quantity }));
    const total = round2(items.reduce((s, i) => s + i.price * i.quantity, 0) + 120); // cart + EXPRESS fee
    return send(res, 200, { id, userId: MOCK_USER_ID, status: 'PENDING_PAYMENT', total, items, createdAt: new Date().toISOString() });
  }],
  // C9 — Order status update from Shipping
  ['PATCH', /^\/internal\/orders\/([^/]+)\/status$/, 'order', true, async (req, res, [id]) => {
    const body = await readBody(req);
    if (!['SHIPPED', 'DELIVERED'].includes(body.status)) return error(res, 400, ['status must be one of: SHIPPED, DELIVERED']);
    return send(res, 200, { id, status: body.status });
  }],
  // C11 — Create shipment
  ['POST', /^\/internal\/shipments$/, 'shipping', true, async (req, res) => {
    const body = await readBody(req);
    if (!body.orderId || !body.userId || !body.methodCode || !body.address) {
      return error(res, 400, ['orderId, userId, methodCode and address are required']);
    }
    return send(res, 201, { id: randomBytes(12).toString('hex'), orderId: body.orderId, trackingNumber: trackingNumber(), status: 'CREATED', methodCode: body.methodCode });
  }],
  // C13 — Shipping methods (public)
  ['GET', /^\/shipping\/methods$/, 'shipping', false, (req, res) => send(res, 200, data.shippingMethods)],
  // C12 — Notifications (printed in the terminal)
  ['POST', /^\/internal\/notifications$/, 'notification', true, async (req, res) => {
    const body = await readBody(req);
    if (!body.type || !body.title || !body.message || !['user', 'admin'].includes(body.audience)) {
      return error(res, 400, ['audience, type, title and message are required']);
    }
    console.log(`   🔔 notification for ${body.audience === 'admin' ? 'ADMINS' : 'user ' + body.userId}: [${body.type}] ${body.title} — ${body.message}`);
    return send(res, 201, { id: randomUUID().replace(/-/g, '').slice(0, 24) });
  }],
  // Health
  ['GET', /^\/health$/, 'mocks', false, (req, res) => send(res, 200, { status: 'ok', service: 'mock-server', failing: [...FAIL] })],
];

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const path = (req.url ?? '/').split('?')[0];
  res.on('finish', () => console.log(`${req.method} ${req.url} → ${res.statusCode} (${Date.now() - started}ms)`));
  for (const [method, regex, service, internal, handler] of routes) {
    const m = path.match(regex);
    if (!m || req.method !== method) continue;
    if (FAIL.has(service)) return error(res, 503, `${service} (mock) is configured to fail (MOCK_FAIL)`);
    if (internal && req.headers['x-internal-api-key'] !== INTERNAL_API_KEY) {
      return error(res, 401, 'Invalid internal API key');
    }
    try {
      return await handler(req, res, m.slice(1).map(decodeURIComponent));
    } catch (e) {
      console.error(e);
      return error(res, 500, 'Mock server error');
    }
  }
  return error(res, 404, `The mock server has no route ${req.method} ${path}. Check docs/contracts/.`);
});

server.listen(PORT, () => {
  console.log(`Mock services listening on http://localhost:${PORT}`);
  console.log(`  MOCK_USER_ID=${MOCK_USER_ID}  MOCK_FAIL=${[...FAIL].join(',') || '(none)'}`);
  console.log('  Point any teammate *_SERVICE_URL in your .env at this address. Every request is logged below.\n');
});
