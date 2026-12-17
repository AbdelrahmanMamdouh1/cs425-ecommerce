// BASE FILE — do not modify. SERVER components only (SSR / SSG / ISR pages).
import 'server-only';
import { cookies } from 'next/headers';
import { ApiError, parseResponse } from './api';
import { TOKEN_COOKIE } from './auth';

export { ApiError };

/** Gateway base URL for server-side code, e.g. http://localhost:4000/api */
export const SERVER_API_URL =
  process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/**
 * Server-side call to the gateway for SSR pages: forwards the logged-in user's token cookie and never caches.
 * Example (SSR page): export const dynamic = 'force-dynamic';
 *                     const orders = await serverFetch<Paginated<Order>>('/orders');
 * For SSG/ISR pages do NOT use this (it reads cookies, which makes the page dynamic):
 * use fetch(`${SERVER_API_URL}/...`, { cache: 'force-cache' }) or { next: { revalidate: N } } instead.
 */
export async function serverFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${SERVER_API_URL}${path}`, { cache: 'no-store', ...init, headers });
  return parseResponse<T>(res);
}
