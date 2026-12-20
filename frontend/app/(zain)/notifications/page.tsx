// Rendering: SSR — because notifications are user-specific and must be fresh on every visit,
// so the page is rendered on the server for each request with the user's token cookie.
import Link from 'next/link';
import { serverFetch } from '@/lib/server-api';
import { requireUser } from '@/lib/server-auth';
import type { Paginated } from '@/lib/types';
import MarkAllReadButton from '@/components/zain/MarkAllReadButton';
import type { NotificationItem } from '@/components/zain/types';

export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  await requireUser(); // redirects to /login when logged out

  let data: Paginated<NotificationItem> | null = null;
  let error: string | null = null;
  try {
    data = await serverFetch<Paginated<NotificationItem>>('/notifications?limit=50');
  } catch (e) {
    error = e instanceof Error ? e.message : 'Could not load notifications';
  }

  const unread = data?.items.filter((n) => !n.read).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Notifications</h1>
          {data && (
            <p className="text-sm text-slate-500">
              {data.total} total · {unread} unread
            </p>
          )}
        </div>
        <MarkAllReadButton disabled={!data || unread === 0} />
      </div>

      {error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {data && data.items.length === 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          You have no notifications yet.
        </div>
      )}

      {data && data.items.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {data.items.map((n) => (
            <li key={n.id} className={`flex gap-3 p-4 ${n.read ? '' : 'bg-blue-50/50'}`}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-[var(--brand)]'}`} />
              <div className="flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className={n.read ? 'text-slate-700' : 'font-bold text-slate-900'}>{n.title}</p>
                  <time className="text-xs text-slate-500" dateTime={n.createdAt}>
                    {new Date(n.createdAt).toLocaleString('en-GB')}
                  </time>
                </div>
                <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                <div className="mt-1 flex gap-3 text-xs">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{n.type}</span>
                  {n.audience === 'admin' && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">admin</span>}
                  {n.link && (
                    <Link href={n.link} className="text-[var(--brand)] hover:underline">
                      Open →
                    </Link>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
