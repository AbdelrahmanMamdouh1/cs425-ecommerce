// Rendering: ISR (revalidate = 300) — because best sellers are public and the same for everyone,
// but change over time: the static page is re-generated in the background at most every 5 minutes.
import { formatMoney, type TopProduct } from '@/components/reham/types';
import { SERVER_API_URL } from '@/lib/server-api';

export const revalidate = 300;

async function loadTopProducts(): Promise<TopProduct[]> {
  // try/catch: a sleeping backend during the build renders an empty state instead of failing.
  try {
    const res = await fetch(`${SERVER_API_URL}/orders/stats/top-products?limit=10`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    return (await res.json()) as TopProduct[];
  } catch {
    return [];
  }
}

export default async function BestSellersPage() {
  const products = await loadTopProducts();
  const generatedAt = new Date().toLocaleString('en-GB');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Best sellers</h1>
        <p className="text-sm text-slate-500">Top products by units sold (paid orders only).</p>
      </div>

      {products.length === 0 ? (
        <p className="text-slate-500">No sales yet — check back soon.</p>
      ) : (
        <ol className="space-y-2">
          {products.map((p, index) => (
            <li key={p.productId} className="flex items-center gap-4 rounded-lg border border-slate-200 bg-white p-4">
              <span className="w-8 text-2xl font-bold text-[var(--brand)]">{index + 1}</span>
              <a href={`/products/${p.productId}`} className="flex-1 font-medium hover:underline">
                {p.name}
              </a>
              <span className="text-sm text-slate-600">{p.unitsSold} sold</span>
              <span className="w-32 text-right text-sm font-medium">{formatMoney(p.revenue)}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs text-slate-400">Generated at {generatedAt} · refreshed at most every 5 minutes</p>
    </div>
  );
}
