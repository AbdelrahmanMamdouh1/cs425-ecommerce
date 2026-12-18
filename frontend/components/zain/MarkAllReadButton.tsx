'use client';
// Small client component used by the SSR page /notifications.
// PATCH /notifications/read-all, then router.refresh() re-renders the server page with fresh data.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { clientFetch } from '@/lib/api';

export default function MarkAllReadButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function markAll() {
    setBusy(true);
    setError(null);
    try {
      await clientFetch<{ updated: number }>('/notifications/read-all', { method: 'PATCH' });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not mark as read');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-sm text-red-600">{error}</span>}
      <button
        type="button"
        onClick={markAll}
        disabled={busy || disabled}
        className="rounded bg-[var(--brand)] px-3 py-1.5 text-sm text-white disabled:opacity-50"
      >
        {busy ? 'Marking…' : 'Mark all as read'}
      </button>
    </div>
  );
}
