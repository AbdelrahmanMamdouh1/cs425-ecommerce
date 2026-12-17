// Self-test for the mock server: `npm test` inside mocks/. Starts the server on a free port and checks C1–C13.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 4998;
const KEY = 'test-key';
const base = `http://localhost:${PORT}`;

const child = spawn(process.execPath, [join(here, 'server.mjs')], {
  env: { ...process.env, PORT: String(PORT), INTERNAL_API_KEY: KEY, MOCK_USER_ID: 'user-123', MOCK_FAIL: '' },
  stdio: 'ignore',
});

const call = async (method, path, body, key = KEY) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key ? { 'x-internal-api-key': key } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

const checks = [
  ['C1 product found', () => call('GET', '/products/665e0a1b2c3d4e5f6a7b8c9d'), (r) => r.status === 200 && r.body.name === 'Blue T-Shirt'],
  ['C1 product 404', () => call('GET', '/products/000000000000000000000000'), (r) => r.status === 404],
  ['C2 batch skips unknown', () => call('POST', '/internal/products/batch', { ids: ['665e0a1b2c3d4e5f6a7b8c9d', 'nope'] }), (r) => r.status === 200 && r.body.length === 1],
  ['internal key required', () => call('POST', '/internal/products/batch', { ids: [] }, null), (r) => r.status === 401],
  ['C3 cart', () => call('GET', '/internal/cart/u1'), (r) => r.status === 200 && r.body.items.length === 2 && r.body.subtotal === 1798.98],
  ['C4 clear cart', () => call('DELETE', '/internal/cart/u1'), (r) => r.status === 204],
  ['C5 reserve', () => call('POST', '/internal/reservations', { orderId: 'o1', items: [{ productId: 'p', quantity: 2 }] }), (r) => r.status === 201 && r.body.status === 'RESERVED'],
  ['C5 conflict', () => call('POST', '/internal/reservations', { orderId: 'o1', items: [{ productId: 'p', quantity: 51 }] }), (r) => r.status === 409 && r.body.productId === 'p'],
  ['C6 commit', () => call('POST', '/internal/reservations/o1/commit'), (r) => r.body.status === 'COMMITTED'],
  ['C7 release', () => call('POST', '/internal/reservations/o1/release'), (r) => r.body.status === 'RELEASED'],
  ['C8 order owned by MOCK_USER_ID', () => call('GET', '/internal/orders/o1'), (r) => r.status === 200 && r.body.userId === 'user-123'],
  ['C9 order status', () => call('PATCH', '/internal/orders/o1/status', { status: 'SHIPPED' }), (r) => r.status === 200 && r.body.status === 'SHIPPED'],
  ['C9 bad status', () => call('PATCH', '/internal/orders/o1/status', { status: 'PAID' }), (r) => r.status === 400],
  ['C11 shipment', () => call('POST', '/internal/shipments', { orderId: 'o1', userId: 'u', methodCode: 'EXPRESS', address: {} }), (r) => r.status === 201 && /^TRK-\d{8}-[A-Z0-9]{6}$/.test(r.body.trackingNumber)],
  ['C12 notification', () => call('POST', '/internal/notifications', { audience: 'user', userId: 'u', type: 'ORDER_PAID', title: 'Paid', message: 'ok' }), (r) => r.status === 201 && r.body.id],
  ['C13 shipping methods', () => call('GET', '/shipping/methods', null, null), (r) => r.status === 200 && r.body.length === 3],
  ['unknown route 404', () => call('GET', '/nope'), (r) => r.status === 404],
];

let failed = 0;
try {
  for (let i = 0; i < 50; i++) {
    try { await fetch(base + '/health'); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  for (const [name, run, ok] of checks) {
    const r = await run();
    const pass = ok(r);
    if (!pass) failed++;
    console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : '  → ' + JSON.stringify(r)}`);
  }
} finally {
  child.kill();
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll mock contract checks passed');
process.exit(failed ? 1 : 0);
