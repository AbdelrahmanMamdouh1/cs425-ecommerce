// Rendering: CSR — because the mock payment provider page is pure client interaction
// (two buttons), and afterwards the browser redirects to the order page.
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import StatusBadge from '@/components/reham/StatusBadge';
import { formatMoney, shortId, type Payment } from '@/components/reham/types';
import { ApiError, clientFetch } from '@/lib/api';

export default function MockPaymentPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const router = useRouter();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    clientFetch<Payment>(`/payments/${paymentId}`)
      .then(setPayment)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the payment'));
  }, [paymentId]);

  async function confirm(outcome: 'success' | 'failure') {
    setBusy(true);
    setError(null);
    try {
      const updated = await clientFetch<Payment>(`/payments/${paymentId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      });
      setPayment(updated);
      setMessage(
        updated.status === 'SUCCEEDED'
          ? 'Payment approved. The provider is notifying the shop (webhook)…'
          : `Payment declined: ${updated.failureReason ?? 'simulated failure'}.`,
      );
      // Give the webhook a moment to arrive, then show the order (SSR, always fresh).
      setTimeout(() => router.push(`/orders/${updated.orderId}`), 1500);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not confirm the payment');
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 p-4 text-center">
        <p className="text-lg font-bold text-amber-800">TEST MODE — no card details are collected</p>
        <p className="text-sm text-amber-700">This page simulates a payment provider. No real money is involved.</p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold">Mock payment provider</h1>
        {!payment && !error && <p className="mt-3 text-slate-500">Loading payment…</p>}
        {payment && (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-slate-500">Order #{shortId(payment.orderId)}</p>
            <p className="text-3xl font-bold">{formatMoney(payment.amount, payment.currency)}</p>
            <p className="text-sm">
              Status: <StatusBadge status={payment.status} />
            </p>
            {payment.status === 'PENDING' && (
              <div className="flex gap-3 pt-2">
                <button
                  disabled={busy}
                  onClick={() => confirm('success')}
                  className="flex-1 rounded bg-green-600 py-2 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                >
                  Pay
                </button>
                <button
                  disabled={busy}
                  onClick={() => confirm('failure')}
                  className="flex-1 rounded border border-red-300 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  Simulate failure
                </button>
              </div>
            )}
            {payment.status !== 'PENDING' && !message && (
              <button
                onClick={() => router.push(`/orders/${payment.orderId}`)}
                className="text-sm text-[var(--brand)] underline"
              >
                Go to the order
              </button>
            )}
          </div>
        )}
        {message && <p className="mt-4 rounded bg-slate-100 p-2 text-sm">{message}</p>}
        {error && <p className="mt-4 rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
