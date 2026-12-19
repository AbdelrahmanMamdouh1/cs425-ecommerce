'use client';
// Heart toggle for product cards / the product page: ♡ = not saved, ♥ = saved.
// Reads GET /wishlist/contains/:id, then POST /wishlist/items or DELETE /wishlist/items/:id.
// Abdelrahman can render <WishlistButton productId={...} /> on his product page.
import { useEffect, useState } from 'react';
import { clientFetch } from '@/lib/api';
import { getToken } from '@/lib/auth';

export default function WishlistButton({ productId }: { productId: string }) {
  const [inWishlist, setInWishlist] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hasToken = Boolean(getToken());
    setLoggedIn(hasToken);
    if (!hasToken) return;
    clientFetch<{ inWishlist: boolean }>(`/wishlist/contains/${productId}`)
      .then((res) => setInWishlist(res.inWishlist))
      .catch(() => undefined); // the heart simply stays empty
  }, [productId]);

  async function toggle() {
    if (!loggedIn) {
      window.location.href = '/login';
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (inWishlist) {
        await clientFetch(`/wishlist/items/${productId}`, { method: 'DELETE' });
        setInWishlist(false);
      } else {
        await clientFetch('/wishlist/items', { method: 'POST', body: JSON.stringify({ productId }) });
        setInWishlist(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update your wishlist');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={inWishlist}
        title={inWishlist ? 'Remove from wishlist' : 'Save to wishlist'}
        className={`rounded-full border px-3 py-1 text-sm disabled:opacity-50 ${
          inWishlist ? 'border-rose-300 bg-rose-50 text-rose-600' : 'border-slate-300 text-slate-600'
        }`}
      >
        {inWishlist ? '♥ Saved' : '♡ Save'}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
