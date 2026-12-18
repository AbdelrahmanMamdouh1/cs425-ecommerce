// Rendering: SSG — because the notification types only change when the code changes,
// so the page is built once at build time and served as fast static HTML.
import { SERVER_API_URL } from '@/lib/server-api';
import type { NotificationTypeInfo } from '@/components/zain/types';

export const dynamic = 'force-static';

async function loadTypes(): Promise<NotificationTypeInfo[] | null> {
  // try/catch: a sleeping backend during the build must never break the build.
  try {
    const res = await fetch(`${SERVER_API_URL}/notifications/types`, { cache: 'force-cache' });
    if (!res.ok) return null;
    return (await res.json()) as NotificationTypeInfo[];
  } catch {
    return null;
  }
}

export default async function NotificationTypesPage() {
  const types = await loadTypes();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Notification types</h1>
        <p className="mt-1 text-slate-600">
          The messages the shop can send you. New ones appear under the bell in the navbar within about 10 seconds.
        </p>
      </div>

      {!types || types.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          The list of notification types is not available right now. Please check again later.
        </div>
      ) : (
        <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-sm">
          <thead className="bg-slate-100 text-left text-slate-600">
            <tr>
              <th className="p-3">Type</th>
              <th className="p-3">When it is sent</th>
              <th className="p-3">Who receives it</th>
            </tr>
          </thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.code} className="border-t border-slate-200">
                <td className="p-3 font-mono text-xs">{t.code}</td>
                <td className="p-3">{t.description}</td>
                <td className="p-3">{t.audience === 'admin' ? 'Admins' : 'You'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
