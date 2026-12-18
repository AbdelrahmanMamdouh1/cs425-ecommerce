// Rendering: CSR — because it is an interactive form with private data (cart, address) that calls
// several APIs in sequence from the browser (cart -> shipping methods -> POST /orders -> POST /payments).
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AddressForm, { EMPTY_ADDRESS, validateAddress } from '@/components/reham/AddressForm';
import {
  formatMoney,
  type Address,
  type CartView,
  type Order,
  type Payment,
  type ShippingMethod,
} from '@/components/reham/types';
import { ApiError, clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartView | null>(null);
  const [methods, setMethods] = useState<ShippingMethod[]>([]);
  const [method, setMethod] = useState('STANDARD');
  const [address, setAddress] = useState<Address>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<Partial<Record<keyof Address, string>>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One Idempotency-Key per page load: a double click (or a retry after a network error)
  // sends the same key, so the Order service creates only ONE order.
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  useEffect(() => {
    const user = getUser();
    if (!user) {
      router.replace('/login');
      return;
    }
    setAddress((a) => ({ ...a, fullName: user.name ?? '' }));
    Promise.all([clientFetch<CartView>('/cart'), clientFetch<ShippingMethod[]>('/shipping/methods')])
      .then(([c, m]) => {
        setCart(c);
        setMethods(m);
        if (m.length > 0 && !m.some((x) => x.code === 'STANDARD')) setMethod(m[0].code);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your cart'))
      .finally(() => setLoading(false));
  }, [router]);

  const fee = methods.find((m) => m.code === method)?.price ?? 0;
  const subtotal = cart?.subtotal ?? 0;
  const total = Math.round((subtotal + fee) * 100) / 100;

  async function placeOrder() {
    const v = validateAddress(address);
    setErrors(v);
    if (Object.keys(v).length > 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const order = await clientFetch<Order>('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ shippingMethod: method, shippingAddress: address }),
      });
      const payment = await clientFetch<Payment>('/payments', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.id }),
      });
      router.push(`/checkout/pay/${payment.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError(`Not enough stock: ${e.message}. Please update your cart.`);
      } else if (e instanceof ApiError && e.status === 400) {
        setError(e.message);
      } else {
        setError(e instanceof ApiError ? e.message : 'Something went wrong, please try again');
      }
      setSubmitting(false);
    }
  }

  if (loading) return <p className="text-slate-500">Loading checkout…</p>;

  if (cart && cart.items.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold">Checkout</h1>
        <p className="mt-2 text-slate-600">Your cart is empty.</p>
        <Link href="/products" className="mt-3 inline-block text-[var(--brand)] underline">
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <h1 className="text-2xl font-bold">Checkout</h1>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">Shipping address</h2>
          <AddressForm value={address} onChange={setAddress} errors={errors} />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">Shipping method</h2>
          <div className="space-y-2">
            {methods.map((m) => (
              <label key={m.code} className="flex cursor-pointer items-center gap-3 rounded border border-slate-200 p-3">
                <input
                  type="radio"
                  name="method"
                  checked={method === m.code}
                  onChange={() => setMethod(m.code)}
                />
                <span className="flex-1">
                  <span className="font-medium">{m.name}</span>
                  <span className="ml-2 text-xs text-slate-500">~{m.etaDays} day(s)</span>
                </span>
                <span className="font-medium">{m.price === 0 ? 'Free' : formatMoney(m.price)}</span>
              </label>
            ))}
          </div>
        </section>
      </div>

      <aside className="h-fit space-y-4 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Order summary</h2>
        <ul className="space-y-2 text-sm">
          {cart?.items.map((i) => (
            <li key={i.productId} className="flex justify-between gap-2">
              <span>
                {i.name} × {i.quantity}
              </span>
              <span>{formatMoney(i.price * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 border-t border-slate-200 pt-3 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatMoney(subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd>{formatMoney(fee)}</dd></div>
          <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd>{formatMoney(total)}</dd></div>
        </dl>
        {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <button
          onClick={placeOrder}
          disabled={submitting || !cart}
          className="w-full rounded bg-[var(--brand)] py-2 font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? 'Placing order…' : 'Place order'}
        </button>
      </aside>
    </div>
  );
}
