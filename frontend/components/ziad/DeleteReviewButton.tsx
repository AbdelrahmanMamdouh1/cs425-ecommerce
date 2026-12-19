'use client';
// Small client component used by the SSR page /account/reviews.
// DELETE /reviews/:id, then router.refresh() re-renders the server page with fresh data.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { clientFetch } from '@/lib/api';

export default function DeleteReviewButton({ reviewId }: { reviewId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!window.confirm('Delete this review?')) return;
    setBusy(true);
    setError(null);
    try {
      await clientFetch(`/reviews/${reviewId}`, { method: 'DELETE' });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the review');
      setBusy(false);
    }
  }

  return (
    <span className="flex items-center gap-2">
      {error && <span className="text-xs text-red-600">{error}</span>}
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        className="rounded border border-red-300 px-3 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
      >
        {busy ? 'Deleting…' : 'Delete'}
      </button>
    </span>
  );
}
