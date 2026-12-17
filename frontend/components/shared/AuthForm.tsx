'use client';
// BASE FILE (shared) — login / register form used by app/login and app/register.
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import { saveToken } from '@/lib/auth';
import type { SessionUser } from '@/lib/types';

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const body: Record<string, string> = {
      email: String(form.get('email') ?? ''),
      password: String(form.get('password') ?? ''),
    };
    if (mode === 'register') body.name = String(form.get('name') ?? '');
    try {
      const result = await clientFetch<{ accessToken: string; user: SessionUser }>(`/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      saveToken(result.accessToken);
      const next = new URLSearchParams(window.location.search).get('next') ?? '/';
      // Full page load so the Navbar and server-rendered pages see the new cookie.
      window.location.assign(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server. Is the gateway running?');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-6">
      <h1 className="mb-4 text-xl font-semibold">{mode === 'login' ? 'Log in' : 'Create an account'}</h1>
      <form onSubmit={onSubmit} className="space-y-3">
        {mode === 'register' && (
          <input name="name" required minLength={2} placeholder="Full name" className="w-full rounded border px-3 py-2" />
        )}
        <input name="email" type="email" required placeholder="Email" className="w-full rounded border px-3 py-2" />
        <input name="password" type="password" required minLength={mode === 'register' ? 8 : 1} placeholder="Password"
          className="w-full rounded border px-3 py-2" />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="w-full rounded bg-[var(--brand)] py-2 text-white disabled:opacity-60">
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
        </button>
      </form>
      <p className="mt-4 text-sm text-slate-600">
        {mode === 'login' ? (
          <>No account? <Link href="/register" className="text-[var(--brand)]">Sign up</Link></>
        ) : (
          <>Already registered? <Link href="/login" className="text-[var(--brand)]">Log in</Link></>
        )}
      </p>
    </div>
  );
}
