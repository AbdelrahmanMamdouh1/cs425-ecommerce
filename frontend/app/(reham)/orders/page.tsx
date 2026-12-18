// Rendering: SSR — because "my orders" is personal (needs the login cookie) and must be exactly
// current on every request: statuses change the moment a payment webhook arrives.
import Link from 'next/link';
import StatusBadge from '@/components/reham/StatusBadge';
import { formatDate, formatMoney, shortId, type Order } from '@/components/reham/types';
import { ApiError, serverFetch } from '@/lib/server-api';
import { requireUser } from '@/lib/server-auth';
import type { Paginated } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function OrdersPage() {
  const user = await requireUser();

  let data: Paginated<Order> | null = null;
  let error: string | null = null;
  try {
    data = await serverFetch<Paginated<Order>>('/orders?limit=50');
  } catch (e) {
    error = e instanceof ApiError ? e.message : 'Could not load your orders';
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{user.role === 'admin' ? 'All orders' : 'My orders'}</h1>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      {data && data.items.length === 0 && (
        <p className="text-slate-600">
          No orders yet. <Link href="/products" className="text-[var(--brand)] underline">Start shopping</Link>
        </p>
      )}
      {data && data.items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase text-slate-600">
              <tr>
                <th className="p-3">Order</th>
                <th className="p-3">Date</th>
                <th className="p-3">Items</th>
                <th className="p-3">Total</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.id} className="border-t border-slate-100">
                  <td className="p-3">
                    <Link href={`/orders/${o.id}`} className="font-mono text-[var(--brand)] underline">
                      #{shortId(o.id)}
                    </Link>
                  </td>
                  <td className="p-3">{formatDate(o.createdAt)}</td>
                  <td className="p-3">{o.items.reduce((n, i) => n + i.quantity, 0)}</td>
                  <td className="p-3">{formatMoney(o.total)}</td>
                  <td className="p-3"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-400">Rendered on the server at {new Date().toLocaleTimeString('en-GB')}</p>
    </div>
  );
}
