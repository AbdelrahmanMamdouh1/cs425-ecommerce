'use client';
// Adds the product to Zain's cart (POST /cart/items). Logged-out users are sent to /login.
// With showQuantity, a − / + stepper picks how many (cart-service accepts 1–20).
// After a success it fires the "cart:updated" event so the Navbar's cart badge refreshes.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { CART_UPDATED } from '@/components/shared/events';
import { CartIcon } from '@/components/shared/icons';

const MAX_QTY = 20; // cart-service limit per request

interface Props {
  productId: string;
  disabled?: boolean;
  showQuantity?: boolean;
  /** Upper limit for the stepper, e.g. the units available (never above 20). */
  maxQuantity?: number;
}

export default function AddToCartButton({ productId, disabled, showQuantity, maxQuantity }: Props) {
  const max = Math.max(1, Math.min(MAX_QTY, maxQuantity ?? MAX_QTY));
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const shown = Math.min(quantity, max); // stock may drop below the chosen quantity
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function add() {
    if (!getUser()) return router.push(`/login?next=/products/${productId}`);
    setState('busy');
    try {
      await clientFetch('/cart/items', { method: 'POST', body: JSON.stringify({ productId, quantity: shown }) });
      setState('done');
      setMessage(`Added ${shown} to your cart`);
      window.dispatchEvent(new Event(CART_UPDATED));
    } catch (err) {
      setState('error');
      setMessage(err instanceof ApiError ? err.message : 'Could not add to cart');
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {showQuantity && (
          <div className="flex items-center rounded-xl border border-slate-300 bg-white">
            <button type="button" onClick={() => setQuantity(Math.max(1, shown - 1))} disabled={shown <= 1}
              className="grid h-12 w-11 place-items-center text-lg disabled:text-slate-300" aria-label="Decrease quantity">−</button>
            <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">{shown}</span>
            <button type="button" onClick={() => setQuantity(Math.min(max, shown + 1))} disabled={shown >= max}
              className="grid h-12 w-11 place-items-center text-lg disabled:text-slate-300" aria-label="Increase quantity">+</button>
          </div>
        )}
        <button onClick={add} disabled={disabled || state === 'busy'} className="btn btn-primary btn-lg flex-1 sm:flex-none">
          <CartIcon className="h-5 w-5" />
          {disabled ? 'Out of stock' : state === 'busy' ? 'Adding…' : 'Add to cart'}
        </button>
      </div>
      {message && (
        <p className={`text-sm ${state === 'error' ? 'text-red-600' : 'text-green-700'}`} role="status">
          {message}
          {state === 'done' && <> · <Link href="/cart" className="font-semibold underline">View cart</Link></>}
        </p>
      )}
    </div>
  );
}
