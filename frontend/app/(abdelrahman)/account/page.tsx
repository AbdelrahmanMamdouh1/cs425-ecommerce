// Rendering: SSR — because it shows the logged-in user's own data (profile and counters from several services),
// which is private and different for every visitor, so it is rendered on the server for each request.
import Link from 'next/link';
import { serverFetch } from '@/lib/server-api';
import { requireUser } from '@/lib/server-auth';
import type { Paginated, SessionUser } from '@/lib/types';
import { BagIcon, BellIcon, CartIcon, ChatIcon, HeartIcon, StarIcon, TruckIcon } from '@/components/shared/icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My account' };

/** One counter from another service; null when that service is down (the page still renders). */
async function count(path: string, pickCount: (data: any) => number): Promise<number | null> {
  try {
    return pickCount(await serverFetch(path));
  } catch {
    return null;
  }
}

export default async function AccountPage() {
  const session = await requireUser();
  const [me, orders, cart, wishlist, unread] = await Promise.all([
    serverFetch<SessionUser>('/auth/me').catch(() => session),
    count('/orders?limit=1', (d: Paginated<unknown>) => d.total),
    count('/cart', (d: { itemCount: number }) => d.itemCount),
    count('/wishlist', (d: { items?: unknown[] } | unknown[]) => (Array.isArray(d) ? d.length : d.items?.length ?? 0)),
    count('/notifications/unread-count', (d: { count: number }) => d.count),
  ]);

  const allTiles = [
    { href: '/orders', label: 'My orders', value: orders, icon: BagIcon, text: 'Payments, status and invoices' },
    { href: '/cart', label: 'Cart', value: cart, icon: CartIcon, text: 'Items waiting for checkout' },
    { href: '/wishlist', label: 'Wishlist', value: wishlist, icon: HeartIcon, text: 'Products you saved' },
    { href: '/notifications', label: 'Notifications', value: unread, icon: BellIcon, text: 'Unread messages' },
    { href: '/account/reviews', label: 'My reviews', value: null, icon: StarIcon, text: 'Reviews you wrote' },
    { href: '/track/search', label: 'Track a parcel', value: null, icon: TruckIcon, text: 'Follow a shipment' },
    { href: '/support/chat', label: 'Support chat', value: null, icon: ChatIcon, text: 'Talk to our team' },
  ];

  // An admin manages the shop, so the shopping tile "Wishlist" is not shown to admins.
  const tiles = me.role === 'admin' ? allTiles.filter((t) => t.href !== '/wishlist') : allTiles;

  return (
    <div className="space-y-8">
      <section className="card flex flex-wrap items-center gap-6 p-6 sm:p-8">
        <span className="grid h-20 w-20 place-items-center rounded-full bg-brand-100 text-3xl font-bold text-brand-700">
          {me.name.charAt(0).toUpperCase()}
        </span>
        <div className="flex-1">
          <p className="eyebrow">My account</p>
          <h1 className="mt-1 text-3xl font-bold">Hello, {me.name.split(' ')[0]}!</h1>
          <p className="mt-1 text-slate-500">{me.email}</p>
        </div>
        <span className={`badge ${me.role === 'admin' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
          {me.role === 'admin' ? 'Administrator' : 'Customer'}
        </span>
      </section>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map(({ href, label, value, icon: Icon, text }) => (
          <li key={href}>
            <Link href={href} className="card flex h-full items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                <Icon className="h-6 w-6" />
              </span>
              <span className="flex-1">
                <span className="block font-semibold text-ink">{label}</span>
                <span className="block text-sm text-slate-500">{text}</span>
              </span>
              {value !== null && <span className="text-2xl font-bold tabular-nums text-ink">{value}</span>}
            </Link>
          </li>
        ))}
      </ul>

      {me.role === 'admin' && (
        <section className="card p-6">
          <h2 className="font-semibold">Admin tools</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {[
              ['/admin/products', 'Manage products'],
              ['/admin/inventory', 'Inventory'],
              ['/admin/webhooks', 'Webhooks'],
              ['/admin/support', 'Support console'],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="btn btn-outline">{label}</Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
