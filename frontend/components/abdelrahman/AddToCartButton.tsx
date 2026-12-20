'use client';
// Adds the product to Zain's cart (POST /cart/items). Logged-out users are sent to /login.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';

export default function AddToCartButton({ productId, disabled }: { productId: string; disabled?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function add() {
    if (!getUser()) return router.push('/login');
    setState('busy');
    try {
      await clientFetch('/cart/items', { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) });
      setState('done');
      setMessage('Added to cart');
    } catch (err) {
      setState('error');
      setMessage(err instanceof ApiError ? err.message : 'Could not add to cart');
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={add}
        disabled={disabled || state === 'busy'}
        className="rounded-lg bg-[var(--brand)] px-5 py-2 font-medium text-white disabled:opacity-50"
      >
        {state === 'busy' ? 'Adding…' : 'Add to cart'}
      </button>
      {message && <span className={`text-sm ${state === 'error' ? 'text-red-600' : 'text-green-700'}`}>{message}</span>}
    </div>
  );
}
