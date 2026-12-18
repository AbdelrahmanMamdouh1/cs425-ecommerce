// Rendering: CSR — because it is an admin dashboard of live operational data: the browser
// re-fetches the webhook delivery log every 5 s, so retries appear without reloading the page.
'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import StatusBadge from '@/components/reham/StatusBadge';
import { formatDate, type WebhookDelivery, type WebhookSubscription } from '@/components/reham/types';
import { ApiError, clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import type { Paginated } from '@/lib/types';

const REFRESH_MS = 5000;

export default function AdminWebhooksPage() {
  const router = useRouter();
  const [deliveries, setDeliveries] = useState<Paginated<WebhookDelivery> | null>(null);
  const [subscriptions, setSubscriptions] = useState<WebhookSubscription[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    try {
      const query = status ? `?status=${status}` : '';
      const [d, s] = await Promise.all([
        clientFetch<Paginated<WebhookDelivery>>(`/payments/webhooks/deliveries${query}`),
        clientFetch<WebhookSubscription[]>('/payments/webhooks/subscriptions'),
      ]);
      setDeliveries(d);
      setSubscriptions(s);
      setUpdatedAt(new Date());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the delivery log');
    }
  }, [status]);

  useEffect(() => {
    const user = getUser();
    if (!user) return router.replace('/login');
    if (user.role !== 'admin') return router.replace('/');
    void load();
    const timer = setInterval(load, REFRESH_MS); // auto-refresh
    return () => clearInterval(timer);
  }, [load, router]);

  async function retry(id: string) {
    setRetrying(id);
    try {
      await clientFetch(`/payments/webhooks/deliveries/${id}/retry`, { method: 'POST' });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Retry failed');
    } finally {
      setRetrying(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Webhook deliveries</h1>
          <p className="text-sm text-slate-500">
            Payment → Order events. Refreshes every {REFRESH_MS / 1000} s
            {updatedAt && ` · last update ${updatedAt.toLocaleTimeString('en-GB')}`}
          </p>
        </div>
        <select className="rounded border border-slate-300 px-2 py-1 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="DELIVERED">DELIVERED</option>
          <option value="FAILED">FAILED</option>
        </select>
      </div>

      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase text-slate-600">
            <tr>
              <th className="p-2">Status</th>
              <th className="p-2">Event</th>
              <th className="p-2">Attempts</th>
              <th className="p-2">Last code</th>
              <th className="p-2">Last error</th>
              <th className="p-2">Created</th>
              <th className="p-2">Delivered / next retry</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {deliveries?.items.map((d) => (
              <tr key={d.id} className="border-t border-slate-100 align-top">
                <td className="p-2"><StatusBadge status={d.status} /></td>
                <td className="p-2">
                  <div className="font-medium">{d.event}</div>
                  <div className="font-mono text-xs text-slate-400" title={d.url}>{d.eventId.slice(0, 8)}…</div>
                </td>
                <td className="p-2">{d.attempts}</td>
                <td className="p-2">{d.lastStatusCode ?? '—'}</td>
                <td className="max-w-xs truncate p-2 text-red-700" title={d.lastError}>{d.lastError ?? '—'}</td>
                <td className="p-2 text-xs">{formatDate(d.createdAt)}</td>
                <td className="p-2 text-xs">
                  {d.status === 'DELIVERED' ? formatDate(d.deliveredAt) : d.status === 'PENDING' ? formatDate(d.nextRetryAt) : '—'}
                </td>
                <td className="p-2">
                  {d.status === 'FAILED' && (
                    <button
                      onClick={() => retry(d.id)}
                      disabled={retrying === d.id}
                      className="rounded bg-[var(--brand)] px-2 py-1 text-xs text-white disabled:opacity-50"
                    >
                      {retrying === d.id ? 'Retrying…' : 'Retry'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {deliveries && deliveries.items.length === 0 && (
              <tr><td colSpan={8} className="p-4 text-center text-slate-500">No deliveries yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {deliveries && <p className="text-xs text-slate-500">Showing {deliveries.items.length} of {deliveries.total}</p>}

      <section>
        <h2 className="mb-2 text-lg font-semibold">Subscriptions</h2>
        <ul className="space-y-2">
          {subscriptions.map((s) => (
            <li key={s.id} className="rounded border border-slate-200 bg-white p-3 text-sm">
              <div className="font-mono">{s.url}</div>
              <div className="text-xs text-slate-500">
                {s.events.join(', ')} · {s.active ? 'active' : 'inactive'} {s.description && `· ${s.description}`}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
