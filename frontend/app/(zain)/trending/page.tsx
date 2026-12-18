// Rendering: ISR (revalidate = 120) — because "trending" is public data that changes slowly:
// everyone gets fast static HTML, and Next.js regenerates it in the background at most every 2 minutes.
import Link from 'next/link';
import { SERVER_API_URL } from '@/lib/server-api';
import type { PopularProduct } from '@/components/zain/types';

export const revalidate = 120;

async function loadPopular(): Promise<PopularProduct[] | null> {
  // try/catch: if the cart service is asleep while building, show an empty state instead of failing.
  try {
    const res = await fetch(`${SERVER_API_URL}/cart/stats/popular?limit=10`, { next: { revalidate: 120 } });
    if (!res.ok) return null;
    return (await res.json()) as PopularProduct[];
  } catch {
    return null;
  }
}

export default async function TrendingPage() {
  const products = await loadPopular();
  const generatedAt = new Date().toISOString(); // shows when this static page was (re)generated

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Trending now</h1>
        <p className="mt-1 text-slate-600">The products that appear in the most shopping carts.</p>
      </div>

      {!products || products.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          Nothing is trending yet. Add something to your cart!
        </div>
      ) : (
        <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {products.map((p, i) => (
            <li key={p.productId} className="flex items-center gap-4 p-4">
              <span className="w-8 text-xl font-bold text-[var(--brand)]">#{i + 1}</span>
              <Link href={`/products/${p.productId}`} className="flex-1 font-medium hover:text-[var(--brand)]">
                {p.name}
              </Link>
              <span className="text-sm text-slate-600">
                in {p.timesInCarts} cart{p.timesInCarts === 1 ? '' : 's'} · {p.totalQuantity} unit
                {p.totalQuantity === 1 ? '' : 's'}
              </span>
            </li>
          ))}
        </ol>
      )}

      <p className="text-xs text-slate-500">
        Last generated at <time dateTime={generatedAt}>{generatedAt.replace('T', ' ').slice(0, 19)} UTC</time> · refreshed
        at most every 120 s (ISR)
      </p>
    </div>
  );
}
