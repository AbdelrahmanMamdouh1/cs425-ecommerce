'use client';
// Rendering: CSR — because the wishlist is private and interactive (remove buttons) and has no SEO value:
// the server sends an empty shell and the browser loads GET /api/wishlist in useEffect (visible in DevTools → Network).
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { clientFetch } from '@/lib/api';
import { getToken } from '@/lib/auth';
import type { Wishlist } from '@/components/ziad/types';

const formatPrice = (value: number) =>
  new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(value);

export default function WishlistPage() {
  const [wishlist, setWishlist] = useState<Wishlist | null>(null);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null); // null = not checked yet
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setWishlist(await clientFetch<Wishlist>('/wishlist'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your wishlist');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const hasToken = Boolean(getToken());
    setLoggedIn(hasToken);
    if (hasToken) void load();
    else setLoading(false);
  }, [load]);

  async function remove(productId: string) {
    setBusyId(productId);
    setError(null);
    try {
      setWishlist(await clientFetch<Wishlist>(`/wishlist/items/${productId}`, { method: 'DELETE' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove the product');
    } finally {
      setBusyId(null);
    }
  }

  if (loggedIn === false) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
        <p className="text-slate-600">Log in to see the products you saved.</p>
        <Link href="/login" className="mt-3 inline-block rounded bg-[var(--brand)] px-4 py-2 text-white">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My wishlist</h1>
        <p className="mt-1 text-slate-600">Products you saved for later.</p>
      </div>

      {wishlist && !wishlist.catalogAvailable && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          Product details are temporarily unavailable (the catalog service is not responding). Your saved items are
          safe.
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : !wishlist || wishlist.items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          Your wishlist is empty.{' '}
          <Link href="/products" className="text-[var(--brand)] underline">
            Browse products
          </Link>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            {wishlist.count} saved product{wishlist.count === 1 ? '' : 's'}
          </p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {wishlist.items.map((item) => (
              <li key={item.productId} className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
                {item.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image} alt={item.name ?? 'Product'} className="mb-3 aspect-square w-full rounded object-cover" />
                ) : (
                  <div className="mb-3 flex aspect-square w-full items-center justify-center rounded bg-slate-100 text-slate-400">
                    No image
                  </div>
                )}
                <Link href={`/products/${item.productId}`} className="font-medium hover:text-[var(--brand)]">
                  {item.name ?? (wishlist.catalogAvailable ? 'Product no longer available' : `Product ${item.productId}`)}
                </Link>
                {item.price !== undefined && <span className="text-slate-700">{formatPrice(item.price)}</span>}
                {item.isActive === false && <span className="text-xs text-amber-700">Currently not for sale</span>}
                <div className="mt-auto flex gap-2 pt-3">
                  <Link
                    href={`/products/${item.productId}`}
                    className="flex-1 rounded bg-[var(--brand)] px-3 py-1.5 text-center text-sm text-white"
                  >
                    Add to cart
                  </Link>
                  <button
                    type="button"
                    onClick={() => remove(item.productId)}
                    disabled={busyId === item.productId}
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {busyId === item.productId ? 'Removing…' : 'Remove'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
