// BASE FILE — do not modify. Client-safe helpers for the login token (cookie "token").
// For server components use lib/server-auth.ts (getServerUser, requireUser).
import type { SessionUser } from './types';

export const TOKEN_COOKIE = 'token';

/** Decodes the JWT payload (no signature check — the backend verifies it). Returns null if expired/invalid. */
export function decodeToken(token: string | null | undefined): SessionUser | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    const p = JSON.parse(json);
    if (p.exp && p.exp * 1000 < Date.now()) return null;
    return { id: p.sub, name: p.name, email: p.email, role: p.role };
  } catch {
    return null;
  }
}

/** The token from the browser cookie (null on the server or when logged out). */
export function getToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${TOKEN_COOKIE}=`));
  return match ? decodeURIComponent(match.slice(TOKEN_COOKIE.length + 1)) : null;
}

/** The logged-in user in the browser, or null. */
export function getUser(): SessionUser | null {
  return decodeToken(getToken());
}

export function saveToken(token: string): void {
  const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${TOKEN_COOKIE}=${encodeURIComponent(token)}; path=/; max-age=86400; samesite=lax${secure}`;
}

export function logout(): void {
  document.cookie = `${TOKEN_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
