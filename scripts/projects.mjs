// The list of runnable projects in this monorepo (used by the other scripts).
export const PROJECTS = [
  { name: 'mocks', dir: 'mocks', dev: ['start'], port: 4999 },
  { name: 'gateway', dir: 'gateway', dev: ['run', 'start:dev'], port: 4000 },
  { name: 'auth', dir: 'services/auth-service', dev: ['run', 'start:dev'], port: 4001 },
  { name: 'catalog', dir: 'services/catalog-service', dev: ['run', 'start:dev'], port: 4010 },
  { name: 'inventory', dir: 'services/inventory-service', dev: ['run', 'start:dev'], port: 4011 },
  { name: 'order', dir: 'services/order-service', dev: ['run', 'start:dev'], port: 4020 },
  { name: 'payment', dir: 'services/payment-service', dev: ['run', 'start:dev'], port: 4021 },
  { name: 'shipping', dir: 'services/shipping-service', dev: ['run', 'start:dev'], port: 4030 },
  { name: 'chat', dir: 'services/chat-service', dev: ['run', 'start:dev'], port: 4031 },
  { name: 'review', dir: 'services/review-service', dev: ['run', 'start:dev'], port: 4040 },
  { name: 'wishlist', dir: 'services/wishlist-service', dev: ['run', 'start:dev'], port: 4041 },
  { name: 'cart', dir: 'services/cart-service', dev: ['run', 'start:dev'], port: 4050 },
  { name: 'notification', dir: 'services/notification-service', dev: ['run', 'start:dev'], port: 4051 },
  { name: 'frontend', dir: 'frontend', dev: ['run', 'dev'], port: 3000 },
];

/** Filters by --only=a,b (names) if given. */
export function selected(argv = process.argv) {
  const only = argv.find((a) => a.startsWith('--only='));
  if (!only) return PROJECTS;
  const names = only.slice(7).split(',').map((s) => s.trim());
  return PROJECTS.filter((p) => names.includes(p.name));
}
