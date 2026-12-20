// Rendering: ISR (revalidate = 3600) — because the help centre is public and rarely changes,
// but topics can be updated without a redeploy: Next.js regenerates the page at most once an hour.
import Link from 'next/link';
import type { Topic } from '@/components/retaj/types';
import { SERVER_API_URL } from '@/lib/server-api';

export const revalidate = 3600; // seconds

async function getTopics(): Promise<Topic[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/chat/topics`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    return (await res.json()) as Topic[];
  } catch {
    return []; // backend asleep during the build → friendly empty state
  }
}

export default async function SupportPage() {
  const topics = await getTopics();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <h1 className="text-2xl font-bold">Help centre</h1>
          <p className="text-sm text-slate-500">Choose a topic, or chat live with our support team.</p>
        </div>
        <Link href="/support/chat" className="rounded bg-[var(--brand)] px-4 py-2 text-sm text-white">
          Chat with us
        </Link>
      </div>

      {topics.length === 0 ? (
        <p className="rounded bg-amber-50 p-4 text-amber-800">Help topics are not available right now.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((t) => (
            <article key={t.code} className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="font-semibold">{t.title}</h2>
              <p className="flex-1 py-2 text-sm text-slate-600">{t.description}</p>
              <Link href={`/support/chat?topic=${t.code}`} className="text-sm text-[var(--brand)] underline">
                Chat about this
              </Link>
            </article>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-400">Generated at {new Date().toLocaleString()} (refreshed at most once an hour)</p>
    </div>
  );
}
