'use client';
// BASE FILE (shared) — login / register form used by app/login and app/register.
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import { saveToken } from '@/lib/auth';
import type { SessionUser } from '@/lib/types';
import { BagIcon, ShieldIcon, TruckIcon } from './icons';

/** Only follow ?next= to a page of THIS site ("/orders"), never "//evil.com" or "https://…" (open redirect). */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get('next') ?? '/';
  return next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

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
      // Full page load so the Navbar and server-rendered pages see the new cookie.
      window.location.assign(safeNext());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server. Is the gateway running?');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-2">
      {/* Brand panel (large screens) */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-white lg:flex">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-600/40 blur-3xl" />
        <div className="relative flex items-center gap-2 text-lg font-extrabold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600"><BagIcon className="h-5 w-5" /></span>
          Shop Easily
        </div>
        <div className="relative">
          <h2 className="text-3xl font-bold text-white">{isLogin ? 'Welcome back!' : 'Join Shop Easily'}</h2>
          <p className="mt-3 text-slate-300">
            {isLogin ? 'Log in to see your cart, orders and wishlist.' : 'Create a free account to save your cart, follow orders and write reviews.'}
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-200">
            <li className="flex items-center gap-3"><TruckIcon className="h-5 w-5 text-brand-100" /> Track every order live</li>
            <li className="flex items-center gap-3"><ShieldIcon className="h-5 w-5 text-brand-100" /> Secure payments</li>
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">CS425 team project</p>
      </div>

      {/* Form */}
      <div className="p-8 sm:p-12">
        <h1 className="text-2xl font-bold">{isLogin ? 'Log in to your account' : 'Create an account'}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isLogin ? (
            <>New here? <Link href="/register" className="font-semibold text-brand-600 hover:underline">Create an account</Link></>
          ) : (
            <>Already registered? <Link href="/login" className="font-semibold text-brand-600 hover:underline">Log in</Link></>
          )}
        </p>
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          {mode === 'register' && (
            <div>
              <label htmlFor="name" className="label">Full name</label>
              <input id="name" name="name" required minLength={2} autoComplete="name" placeholder="Jane Doe" className="input" />
            </div>
          )}
          <div>
            <label htmlFor="email" className="label">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="input" />
          </div>
          <div>
            <label htmlFor="password" className="label">Password</label>
            <input id="password" name="password" type="password" required minLength={isLogin ? 1 : 8}
              autoComplete={isLogin ? 'current-password' : 'new-password'} placeholder={isLogin ? '••••••••' : 'At least 8 characters'} className="input" />
          </div>
          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}
          <button disabled={busy} className="btn btn-primary btn-lg w-full">
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
