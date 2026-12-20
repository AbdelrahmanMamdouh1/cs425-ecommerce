'use client';
// On the order page: (re)start payment for an unpaid order -> POST /payments -> mock provider page.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import type { Payment } from './types';

export default function PayOrderButton({ orderId, retry }: { orderId: string; retry?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const payment = await clientFetch<Payment>('/payments', {
        method: 'POST',
        body: JSON.stringify({ orderId }),
      });
      router.push(`/checkout/pay/${payment.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start the payment');
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        onClick={pay}
        disabled={busy}
        className="rounded bg-[var(--brand)] px-3 py-1.5 text-sm text-white hover:opacity-90 disabled:opacity-50"
      >
        {busy ? 'Opening…' : retry ? 'Try paying again' : 'Pay now'}
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
