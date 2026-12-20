// Rendering: SSR — because an order is private (needs the login cookie) and changes the moment a
// payment webhook arrives (PAID, shipment created), so it must be rendered fresh on every request.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CancelOrderButton from '@/components/reham/CancelOrderButton';
import OrderStatusTimeline from '@/components/reham/OrderStatusTimeline';
import PayOrderButton from '@/components/reham/PayOrderButton';
import StatusBadge from '@/components/reham/StatusBadge';
import { formatDate, formatMoney, shortId, type Order } from '@/components/reham/types';
import { ApiError, serverFetch } from '@/lib/server-api';
import { requireUser } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function OrderDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser();

  let order: Order;
  try {
    order = await serverFetch<Order>(`/orders/${id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    const message = e instanceof ApiError ? e.message : 'Could not load the order';
    return <p className="rounded bg-red-50 p-3 text-red-700">{message}</p>;
  }

  const unpaid = order.status === 'PENDING_PAYMENT' || order.status === 'PAYMENT_FAILED';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/orders" className="text-sm text-[var(--brand)] underline">← My orders</Link>
          <h1 className="mt-1 text-2xl font-bold">
            Order #{shortId(order.id)} <StatusBadge status={order.status} />
          </h1>
          <p className="text-sm text-slate-500">Placed {formatDate(order.createdAt)}</p>
        </div>
        {unpaid && (
          <div className="flex gap-3">
            <PayOrderButton orderId={order.id} retry={order.status === 'PAYMENT_FAILED'} />
            <CancelOrderButton orderId={order.id} />
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="mb-3 font-semibold">Items</h2>
          <table className="w-full text-sm">
            <tbody>
              {order.items.map((i) => (
                <tr key={i.productId} className="border-b border-slate-100">
                  <td className="py-2">{i.name}</td>
                  <td className="py-2 text-right">{formatMoney(i.price)} × {i.quantity}</td>
                  <td className="py-2 text-right font-medium">{formatMoney(i.price * i.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatMoney(order.subtotal)}</dd></div>
            <div className="flex justify-between"><dt>Shipping ({order.shippingMethod})</dt><dd>{formatMoney(order.shippingFee)}</dd></div>
            <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd>{formatMoney(order.total)}</dd></div>
          </dl>
        </section>

        <section className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm">
            <h2 className="mb-2 font-semibold">Shipping to</h2>
            <p>{order.shippingAddress.fullName}</p>
            <p>{order.shippingAddress.line1}</p>
            <p>{order.shippingAddress.city}, {order.shippingAddress.country}</p>
            <p>{order.shippingAddress.phone}</p>
            {order.trackingNumber && (
              <p className="mt-3">
                Tracking:{' '}
                <Link href={`/track/${order.trackingNumber}`} className="font-mono text-[var(--brand)] underline">
                  {order.trackingNumber}
                </Link>
              </p>
            )}
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-semibold">Status history</h2>
            <OrderStatusTimeline history={order.statusHistory} />
          </div>
        </section>
      </div>
      <p className="text-xs text-slate-400">Rendered on the server at {new Date().toLocaleTimeString('en-GB')}</p>
    </div>
  );
}
