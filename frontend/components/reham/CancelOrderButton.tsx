'use client';
// Client island inside the SSR order page: cancels an unpaid order, then re-renders the page on the server.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';

export default function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    if (!confirm('Cancel this order? Reserved stock will be released.')) return;
    setBusy(true);
    setError(null);
    try {
      await clientFetch(`/orders/${orderId}/cancel`, { method: 'PATCH' });
      router.refresh(); // fetch the SSR page again -> shows CANCELLED
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not cancel the order');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        onClick={cancel}
        disabled={busy}
        className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
      >
        {busy ? 'Cancelling…' : 'Cancel order'}
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
