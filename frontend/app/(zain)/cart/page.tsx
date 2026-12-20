'use client';
// Rendering: CSR — because the cart is private, changes with every click and has no SEO value:
// the server sends an empty shell and the browser loads GET /api/cart in useEffect (visible in DevTools → Network).
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { clientFetch } from '@/lib/api';
import { getToken } from '@/lib/auth';
import CartItemRow, { formatPrice } from '@/components/zain/CartItemRow';
import type { Cart } from '@/components/zain/types';

export default function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null); // null = not checked yet
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCart(await clientFetch<Cart>('/cart'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your cart');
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

  // Runs one cart change, then shows the cart returned by the service.
  async function change(action: () => Promise<Cart | undefined>) {
    setBusy(true);
    setError(null);
    try {
      const updated = await action();
      if (updated) setCart(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const setQuantity = (productId: string, quantity: number) =>
    change(() =>
      clientFetch<Cart>(`/cart/items/${productId}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }),
    );
  const remove = (productId: string) =>
    change(() => clientFetch<Cart>(`/cart/items/${productId}`, { method: 'DELETE' }));
  const empty = () =>
    change(async () => {
      await clientFetch('/cart', { method: 'DELETE' });
      return cart ? { ...cart, items: [], subtotal: 0, itemCount: 0 } : undefined;
    });

  if (loggedIn === false) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-2xl font-bold">Your cart</h1>
        <p className="mt-2 text-slate-600">Please log in to see your cart.</p>
        <Link href="/login" className="mt-4 inline-block rounded bg-[var(--brand)] px-4 py-2 text-white">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Your cart</h1>
        {cart && cart.items.length > 0 && (
          <button
            type="button"
            onClick={empty}
            disabled={busy}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-50"
          >
            Empty cart
          </button>
        )}
      </div>

      {error && (
        <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}{' '}
          <button className="underline" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Loading your cart…</p>
      ) : !cart || cart.items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          Your cart is empty.{' '}
          <Link href="/products" className="text-[var(--brand)] underline">
            Browse products
          </Link>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="pb-2">Product</th>
                <th className="pb-2 text-right">Price</th>
                <th className="pb-2 text-center">Quantity</th>
                <th className="pb-2 text-right">Total</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {cart.items.map((item) => (
                <CartItemRow key={item.productId} item={item} busy={busy} onQuantity={setQuantity} onRemove={remove} />
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4">
            <p className="text-slate-600">
              {cart.itemCount} item{cart.itemCount === 1 ? '' : 's'} · Subtotal{' '}
              <span className="text-lg font-bold text-slate-800">{formatPrice(cart.subtotal)}</span>
            </p>
            <Link href="/checkout" className="rounded bg-[var(--brand)] px-4 py-2 text-white">
              Proceed to checkout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
