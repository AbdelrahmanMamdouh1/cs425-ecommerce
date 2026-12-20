// Rendering: SSR — because the result depends on the search/filter/page in the URL and on the latest prices,
// so the server renders fresh HTML for every request (and search engines see real content).
import Link from 'next/link';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import ProductGrid from '@/components/abdelrahman/ProductGrid';
import SearchBar from '@/components/abdelrahman/SearchBar';
import type { Category, Product } from '@/components/abdelrahman/types';

export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const values = {
    search: one(sp.search),
    category: one(sp.category),
    minPrice: one(sp.minPrice),
    maxPrice: one(sp.maxPrice),
    sort: one(sp.sort),
  };
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const query = new URLSearchParams({ page: String(page), limit: '12' });
  for (const [k, v] of Object.entries(values)) if (v) query.set(k, v);

  let data: Paginated<Product> = { items: [], total: 0, page, limit: 12 };
  let categories: Category[] = [];
  let error = '';
  try {
    [data, categories] = await Promise.all([
      serverFetch<Paginated<Product>>(`/products?${query}`),
      serverFetch<Category[]>('/categories'),
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : 'Could not load products';
  }

  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  const pageLink = (p: number) => {
    const q = new URLSearchParams(query);
    q.set('page', String(p));
    return `/products?${q}`;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Products</h1>
      <SearchBar categories={categories} values={values} />
      {error ? <p className="text-red-600">{error}</p> : <ProductGrid products={data.items} />}
      <nav className="flex items-center justify-center gap-4 text-sm">
        {page > 1 && <Link href={pageLink(page - 1)} className="text-[var(--brand)]">← Previous</Link>}
        <span className="text-slate-500">Page {page} of {pages} · {data.total} products</span>
        {page < pages && <Link href={pageLink(page + 1)} className="text-[var(--brand)]">Next →</Link>}
      </nav>
      <p className="text-xs text-slate-400">Server-rendered (SSR) at {new Date().toISOString()}</p>
    </div>
  );
}
