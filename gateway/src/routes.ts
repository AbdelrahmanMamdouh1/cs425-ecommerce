// Which public path prefix goes to which service. Gateway path /api/<x>/... → <SERVICE_URL>/<x>/...
export interface Route {
  prefixes: string[];
  envVar: string;
  service: string;
}

export const ROUTES: Route[] = [
  { prefixes: ['/api/auth'], envVar: 'AUTH_SERVICE_URL', service: 'auth-service' },
  { prefixes: ['/api/products', '/api/categories'], envVar: 'CATALOG_SERVICE_URL', service: 'catalog-service' },
  { prefixes: ['/api/inventory'], envVar: 'INVENTORY_SERVICE_URL', service: 'inventory-service' },
  { prefixes: ['/api/orders'], envVar: 'ORDER_SERVICE_URL', service: 'order-service' },
  { prefixes: ['/api/payments'], envVar: 'PAYMENT_SERVICE_URL', service: 'payment-service' },
  { prefixes: ['/api/shipments', '/api/shipping'], envVar: 'SHIPPING_SERVICE_URL', service: 'shipping-service' },
  { prefixes: ['/api/chat', '/socket.io'], envVar: 'CHAT_SERVICE_URL', service: 'chat-service' },
  { prefixes: ['/api/reviews'], envVar: 'REVIEW_SERVICE_URL', service: 'review-service' },
  { prefixes: ['/api/wishlist'], envVar: 'WISHLIST_SERVICE_URL', service: 'wishlist-service' },
  { prefixes: ['/api/cart'], envVar: 'CART_SERVICE_URL', service: 'cart-service' },
  { prefixes: ['/api/notifications'], envVar: 'NOTIFICATION_SERVICE_URL', service: 'notification-service' },
];

/** Returns the route for a request path, or undefined. Matches "/api/cart" and "/api/cart/..." but not "/api/cartx". */
export function findRoute(path: string): Route | undefined {
  const clean = path.split('?')[0];
  return ROUTES.find((r) => r.prefixes.some((p) => clean === p || clean.startsWith(p + '/') || clean.startsWith(p + '?')));
}

export function targetFor(route: Route): string {
  const url = process.env[route.envVar];
  if (!url) throw new Error(`Missing environment variable ${route.envVar}`);
  return url.replace(/\/+$/, '');
}
