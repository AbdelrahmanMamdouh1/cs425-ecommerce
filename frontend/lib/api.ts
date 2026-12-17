// BASE FILE — do not modify. Safe to use in CLIENT components ('use client') and anywhere else.
// For SERVER components (SSR/SSG/ISR pages) use serverFetch() from lib/server-api.ts.
import { getToken } from './auth';

/** Gateway base URL including /api, e.g. http://localhost:4000/api */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
/** Socket.IO base URL (gateway or chat-service), e.g. http://localhost:4000 */
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Reads a fetch Response: returns JSON (or undefined for 204) and throws ApiError for 4xx/5xx. */
export async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: any = undefined;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const raw = body?.message ?? res.statusText ?? 'Request failed';
    const message = Array.isArray(raw) ? raw.join(', ') : String(raw);
    throw new ApiError(res.status, message, body);
  }
  return body as T;
}

/**
 * Browser-side call to the gateway. Adds "Authorization: Bearer <token>" when the user is logged in.
 * Example: const cart = await clientFetch<Cart>('/cart');
 *          await clientFetch('/cart/items', { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) });
 */
export async function clientFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  return parseResponse<T>(res);
}
