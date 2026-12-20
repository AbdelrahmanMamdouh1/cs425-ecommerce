// Seeds demo data in EVERY service by using the store exactly like real customers do — through the gateway's
// public API. No database is touched directly and no teammate's code is changed: each service validates and
// stores its own data, and the real contracts run (cart → order → inventory reservation → payment →
// signed webhook → shipment → notifications).
//
//   npm run seed:all            (all services + gateway running; run the catalog + inventory seeds first)
//
// Safe to run again: existing users log in, and users that already have orders / reviews / chats are skipped.
// Admin login: ADMIN_EMAIL / ADMIN_PASSWORD environment variables, otherwise read from services/auth-service/.env
// (the same values auth-service uses to create the admin). Credentials are never printed.
import { readFileSync } from 'node:fs';

const API = (process.env.GATEWAY_URL ?? 'http://localhost:4000') + '/api';
const CUSTOMER_PASSWORD = process.env.SEED_CUSTOMER_PASSWORD ?? 'Shopper2026'; // demo accounts only

// ---------- small helpers ----------
let seed = 425; // fixed seed → the same "random" choices every run
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pickMany = (arr, n) => [...arr].sort(() => rand() - 0.5).slice(0, n);
const between = (min, max) => min + Math.floor(rand() * (max - min + 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(`${method} ${path} → ${res.status} ${Array.isArray(data?.message) ? data.message.join(', ') : data?.message ?? ''}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Runs one step; logs and continues on failure so one bad call never stops the whole seed. */
const stats = { warnings: 0 };
async function attempt(label, fn) {
  try {
    return await fn();
  } catch (err) {
    stats.warnings++;
    console.warn(`  ! ${label}: ${err.message}`);
    return undefined;
  }
}

function adminCredentials() {
  let email = process.env.ADMIN_EMAIL;
  let password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    try {
      const env = readFileSync(new URL('../services/auth-service/.env', import.meta.url), 'utf8');
      const get = (key) => env.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '');
      email ??= get('ADMIN_EMAIL');
      password ??= get('ADMIN_PASSWORD');
    } catch {
      /* no .env → handled below */
    }
  }
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (or create services/auth-service/.env)');
  return { email, password };
}

// ---------- demo data ----------
const CUSTOMERS = [
  { name: 'Mona Hassan', email: 'mona.hassan@cs425shop.test', city: 'Cairo', street: '12 Tahrir Street' },
  { name: 'Omar Khaled', email: 'omar.khaled@cs425shop.test', city: 'Alexandria', street: '45 Corniche Road' },
  { name: 'Sara Mahmoud', email: 'sara.mahmoud@cs425shop.test', city: 'Giza', street: '8 Pyramids Avenue' },
  { name: 'Youssef Adel', email: 'youssef.adel@cs425shop.test', city: 'Mansoura', street: '23 University Street' },
  { name: 'Nour Ibrahim', email: 'nour.ibrahim@cs425shop.test', city: 'Tanta', street: '5 El Geish Street' },
  { name: 'Ahmed Samir', email: 'ahmed.samir@cs425shop.test', city: 'Aswan', street: '17 Nile Street' },
  { name: 'Laila Mostafa', email: 'laila.mostafa@cs425shop.test', city: 'Luxor', street: '30 Karnak Temple Road' },
  { name: 'Karim Fathy', email: 'karim.fathy@cs425shop.test', city: 'Port Said', street: '9 Canal Street' },
  { name: 'Hana Tarek', email: 'hana.tarek@cs425shop.test', city: 'Ismailia', street: '14 Mohamed Ali Street' },
  { name: 'Mostafa Nabil', email: 'mostafa.nabil@cs425shop.test', city: 'Suez', street: '3 Port Tawfik Road' },
  { name: 'Yasmin Ali', email: 'yasmin.ali@cs425shop.test', city: 'Zagazig', street: '21 Orabi Square' },
  { name: 'Tamer Gamal', email: 'tamer.gamal@cs425shop.test', city: 'Hurghada', street: '6 Sheraton Road' },
];

const REVIEWS = {
  5: [
    ['Absolutely love it', 'Excellent quality and it arrived quickly. Exactly as described, would buy again.'],
    ['Best purchase this year', 'Great value for the price. The finish feels premium and it works perfectly.'],
    ['Highly recommended', 'I bought one for myself and one as a gift. Everyone in the family loves it.'],
  ],
  4: [
    ['Very good', 'Really happy with it overall. Packaging could be a little better, but the product is great.'],
    ['Great quality', 'Good materials and nice design. Delivery took a day longer than expected.'],
    ['Worth the money', 'Does everything I needed. Minor details could be improved, still recommended.'],
  ],
  3: [
    ['It is okay', 'Decent product for everyday use. Nothing special, but it does the job fine.'],
    ['Average', 'Looks nice in the photos. In person it is a bit smaller than I expected.'],
  ],
  2: [['Not what I expected', 'The quality is lower than I hoped for this price. Customer support was helpful though.']],
};
const RATINGS = [5, 5, 5, 4, 4, 4, 4, 3, 3, 2]; // mostly happy customers, like a real shop

const CHATS = [
  { topicCode: 'SHIPPING', subject: 'When will my parcel arrive?', firstMessage: 'Hi! My order shows "in transit". Can you tell me when it will be delivered?' },
  { topicCode: 'RETURNS', subject: 'Exchange for a different size', firstMessage: 'Hello, the item is a bit too small. Can I exchange it for the next size up?' },
  { topicCode: 'PAYMENT', subject: 'Payment failed but I was charged?', firstMessage: 'My payment failed, but I think the money left my account. Could you check please?' },
  { topicCode: 'OTHER', subject: 'Question about product care', firstMessage: 'How should I clean the item I bought? There were no instructions in the box.' },
  { topicCode: 'ORDER_ISSUE', subject: 'Change delivery address', firstMessage: 'Can I still change the delivery address of my latest order?' },
];

// Order plan per customer: how many orders, and what happens to each payment.
// success = paid (gets a shipment), failure = payment failed, pending = never paid, cancel = cancelled by customer.
const ORDER_PLANS = [
  ['success', 'success', 'success'],
  ['success', 'success'],
  ['success', 'failure'],
  ['success', 'success', 'pending'],
  ['success', 'cancel'],
  ['success', 'success'],
  ['success'],
  ['success', 'success', 'success'],
];
// How far each paid shipment moves (cycled): a mix of every stage.
const SHIPMENT_TARGETS = ['DELIVERED', 'DELIVERED', 'OUT_FOR_DELIVERY', 'IN_TRANSIT', 'DELIVERED', 'PACKED', 'IN_TRANSIT', 'CREATED'];
const SHIPMENT_FLOW = ['CREATED', 'PACKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const SHIPMENT_NOTES = {
  PACKED: 'Packed at the Cairo warehouse',
  IN_TRANSIT: 'Left the Cairo hub',
  OUT_FOR_DELIVERY: 'With the courier for delivery today',
  DELIVERED: 'Delivered to the customer',
};

// ---------- steps ----------
async function loginOrRegister(c) {
  try {
    return await api('/auth/login', { method: 'POST', body: { email: c.email, password: CUSTOMER_PASSWORD } });
  } catch (err) {
    if (err.status !== 401 && err.status !== 404) throw err;
    return api('/auth/register', { method: 'POST', body: { name: c.name, email: c.email, password: CUSTOMER_PASSWORD } });
  }
}

async function waitForOrder(token, orderId, wanted) {
  for (let i = 0; i < 20; i++) {
    const order = await api(`/orders/${orderId}`, { token });
    if (wanted.includes(order.status)) return order;
    await sleep(500);
  }
  return api(`/orders/${orderId}`, { token });
}

async function placeOrder(customer, token, products, outcome) {
  await attempt('clear cart', () => api('/cart', { token, method: 'DELETE' }));
  for (const p of pickMany(products, between(1, 3))) {
    await api('/cart/items', { token, method: 'POST', body: { productId: p.id, quantity: between(1, 2) } });
  }
  const order = await api('/orders', {
    token,
    method: 'POST',
    body: {
      shippingMethod: pick(['STANDARD', 'STANDARD', 'EXPRESS', 'PICKUP']),
      shippingAddress: { fullName: customer.name, line1: customer.street, city: customer.city, country: 'Egypt', phone: `+2010${between(10000000, 99999999)}` /* digits only: shipping-service rejects spaces */ },
    },
  });
  if (outcome === 'cancel') {
    await api(`/orders/${order.id}/cancel`, { token, method: 'PATCH' });
    return { ...order, status: 'CANCELLED' };
  }
  if (outcome === 'pending') return order;

  const payment = await api('/payments', { token, method: 'POST', body: { orderId: order.id } });
  await api(`/payments/${payment.id}/confirm`, { token, method: 'POST', body: { outcome: outcome === 'success' ? 'success' : 'failure' } });
  // The order changes status when payment-service's signed webhook arrives (asynchronous) → wait for it.
  return waitForOrder(token, order.id, outcome === 'success' ? ['PAID', 'SHIPPED', 'DELIVERED'] : ['PAYMENT_FAILED']);
}

async function advanceShipments(adminToken, paidOrderIds) {
  if (paidOrderIds.length === 0) return 0;
  await sleep(1500); // shipment creation (order-service → shipping-service) happens right after the webhook
  const list = await api('/shipments?limit=100', { token: adminToken });
  const ours = list.items.filter((s) => paidOrderIds.includes(s.orderId) && s.status === 'CREATED');
  let moved = 0;
  for (const [i, s] of ours.entries()) {
    const target = SHIPMENT_TARGETS[i % SHIPMENT_TARGETS.length];
    for (const status of SHIPMENT_FLOW.slice(1, SHIPMENT_FLOW.indexOf(target) + 1)) {
      const ok = await attempt(`shipment ${s.trackingNumber} → ${status}`, () =>
        api(`/shipments/${s.id}/status`, { token: adminToken, method: 'PATCH', body: { status, note: SHIPMENT_NOTES[status] } }),
      );
      if (!ok) break;
    }
    moved++;
  }
  const missing = paidOrderIds.length - list.items.filter((s) => paidOrderIds.includes(s.orderId)).length;
  if (missing > 0) console.warn(`  ! ${missing} paid order(s) have no shipment yet (shipping-service slow or down?)`);
  return moved;
}

// ---------- main ----------
async function main() {
  console.log(`Seeding through ${API}\n`);
  await api('/categories').catch(() => {
    throw new Error(`Gateway not reachable at ${API}. Start everything first (npm run dev:all).`);
  });
  const { items: products } = await api('/products?limit=50');
  if (products.length === 0) throw new Error('No products. Run the catalog and inventory seeds first.');
  console.log(`✓ ${products.length} products found in the catalog`);

  const admin = await api('/auth/login', { method: 'POST', body: adminCredentials() });
  console.log(`✓ admin logged in`);

  const count = { users: 0, newUsers: 0, orders: 0, paid: 0, reviews: 0, wishlist: 0, carts: 0, chats: 0 };
  const paidOrderIds = [];
  const conversations = [];

  for (const [i, c] of CUSTOMERS.entries()) {
    const auth = await attempt(`account ${c.email}`, () => loginOrRegister(c));
    if (!auth) continue;
    const token = auth.accessToken;
    count.users++;
    console.log(`\n• ${c.name}`);

    // Orders (+ payments, webhooks, shipments, notifications) — only for customers without orders yet
    const existing = await attempt('list orders', () => api('/orders?limit=1', { token }));
    if (existing && existing.total === 0) {
      count.newUsers++;
      for (const outcome of ORDER_PLANS[i % ORDER_PLANS.length]) {
        const order = await attempt(`order (${outcome})`, () => placeOrder(c, token, products, outcome));
        if (!order) continue;
        count.orders++;
        if (['PAID', 'SHIPPED', 'DELIVERED'].includes(order.status)) {
          count.paid++;
          paidOrderIds.push(order.id);
        }
        console.log(`  order ${order.id} → ${order.status} (${order.total ?? '?'} EGP)`);
      }
    } else if (existing) {
      console.log(`  already has ${existing.total} order(s) — skipped`);
    }

    // Reviews (409 = already reviewed → skipped)
    for (const p of pickMany(products, between(3, 5))) {
      const rating = pick(RATINGS);
      const [title, comment] = pick(REVIEWS[rating]);
      try {
        await api('/reviews', { token, method: 'POST', body: { productId: p.id, rating, title, comment } });
        count.reviews++;
      } catch (err) {
        if (err.status !== 409) {
          stats.warnings++;
          console.warn(`  ! review: ${err.message}`);
        }
      }
    }

    // Wishlist
    for (const p of pickMany(products, between(2, 6))) {
      const ok = await attempt('wishlist', () => api('/wishlist/items', { token, method: 'POST', body: { productId: p.id } }).catch((e) => {
        if (e.status === 409) return null;
        throw e;
      }));
      if (ok) count.wishlist++;
    }

    // Leave something in the cart for every other customer (feeds "Trending")
    if (i % 2 === 0) {
      const cart = await attempt('get cart', () => api('/cart', { token }));
      if (cart && cart.itemCount === 0) {
        for (const p of pickMany(products, between(1, 3))) {
          await attempt('cart item', () => api('/cart/items', { token, method: 'POST', body: { productId: p.id, quantity: between(1, 2) } }));
        }
        count.carts++;
      }
    }

    // Support chat for 5 customers (only if they have none yet)
    if (i < CHATS.length) {
      const mine = await attempt('list chats', () => api('/chat/conversations', { token }));
      const list = Array.isArray(mine) ? mine : mine?.items ?? [];
      if (mine && list.length === 0) {
        const conv = await attempt('chat', () => api('/chat/conversations', { token, method: 'POST', body: CHATS[i] }));
        if (conv) {
          conversations.push({ conv, token });
          count.chats++;
        }
      }
    }
  }

  // Admin work: move shipments forward, answer / close some chats
  console.log('\n• Admin');
  const moved = await attempt('shipments', () => advanceShipments(admin.accessToken, paidOrderIds));
  console.log(`  ${moved ?? 0} shipment(s) moved forward`);
  for (const [i, { conv, token }] of conversations.entries()) {
    if (i % 3 === 2) continue; // some stay OPEN, waiting for an agent
    await attempt('assign chat', () => api(`/chat/conversations/${conv.id}/assign`, { token: admin.accessToken, method: 'PATCH' }));
    if (i === 0) await attempt('close chat', () => api(`/chat/conversations/${conv.id}/close`, { token, method: 'PATCH' }));
  }

  console.log(`
Done.
  customers        ${count.users} (${count.newUsers} got new orders)   password: ${CUSTOMER_PASSWORD}
  orders           ${count.orders} (${count.paid} paid → shipments)
  reviews          ${count.reviews} new
  wishlist items   ${count.wishlist}
  carts left open  ${count.carts}
  support chats    ${count.chats}
  notifications    created by the services themselves (order / payment / shipment events)
  warnings         ${stats.warnings}`);
}

main().catch((err) => {
  console.error(`\n✗ ${err.message}`);
  process.exit(1);
});
