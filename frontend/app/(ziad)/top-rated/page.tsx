// Rendering: ISR (revalidate = 300) — because top-rated products are public, the same for everyone and change slowly:
// visitors get fast static HTML and Next.js regenerates it in the background at most every 5 minutes, without a redeploy.
import Link from 'next/link';
import { SERVER_API_URL } from '@/lib/server-api';
import StarRating from '@/components/ziad/StarRating';
import type { TopRatedProduct } from '@/components/ziad/types';

export const revalidate = 300;

async function loadTopRated(): Promise<TopRatedProduct[] | null> {
  // try/catch: if review-service (or Catalog) is asleep while building, show an empty state instead of failing.
  try {
    const res = await fetch(`${SERVER_API_URL}/reviews/top-rated?limit=10`, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    return (await res.json()) as TopRatedProduct[];
  } catch {
    return null;
  }
}

export default async function TopRatedPage() {
  const products = await loadTopRated();
  const generatedAt = new Date().toISOString(); // shows when this static page was (re)generated

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Top rated</h1>
        <p className="mt-1 text-slate-600">The products our customers rate highest.</p>
      </div>

      {!products || products.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          No rated products yet. Be the first to write a review!
        </div>
      ) : (
        <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {products.map((p, i) => (
            <li key={p.productId} className="flex items-center gap-4 p-4">
              <span className="w-8 text-xl font-bold text-[var(--brand)]">#{i + 1}</span>
              {p.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt="" className="h-12 w-12 rounded object-cover" />
              )}
              <Link href={`/products/${p.productId}`} className="flex-1 font-medium hover:text-[var(--brand)]">
                {p.name}
              </Link>
              <span className="flex items-center gap-2 text-sm text-slate-600">
                <StarRating value={p.average} />
                <span className="font-semibold text-slate-800">{p.average.toFixed(1)}</span>
                <span>
                  ({p.count} review{p.count === 1 ? '' : 's'})
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}

      <p className="text-xs text-slate-500">
        Generated at <time dateTime={generatedAt}>{generatedAt.replace('T', ' ').slice(0, 19)} UTC</time> · refreshed at
        most every 300 s (ISR)
      </p>
    </div>
  );
}
