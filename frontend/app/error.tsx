'use client';
// Shared (owner Abdelrahman). Error boundary for every page: if a page throws while rendering (e.g. a service is
// down), Next.js shows this instead of a blank/technical screen. "reset" re-renders the page segment.
// Rendering: client component (required by Next.js for error boundaries).
import Link from 'next/link';
import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error); // visible in the browser console for debugging (no secrets in error messages)
  }, [error]);

  return (
    <div className="mx-auto max-w-lg py-20 text-center">
      <p className="text-6xl font-extrabold text-brand-600">Oops</p>
      <h1 className="mt-4 text-3xl font-bold">Something went wrong</h1>
      <p className="mt-3 text-slate-500">
        This page could not be loaded right now. One of our services may be restarting — please try again in a moment.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-slate-400">Reference: {error.digest}</p>}
      <div className="mt-8 flex justify-center gap-3">
        <button onClick={reset} className="btn btn-primary">Try again</button>
        <Link href="/" className="btn btn-outline">Back to home</Link>
      </div>
    </div>
  );
}
