// Rendering: SSR — because the result depends on the search/filter/page in the URL and on the latest prices,
// so the server renders fresh HTML for every request (and search engines see real content).
import Link from 'next/link';
import { Suspense } from 'react';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import Breadcrumbs from '@/components/abdelrahman/Breadcrumbs';
import ProductGrid from '@/components/abdelrahman/ProductGrid';
import SearchBar from '@/components/abdelrahman/SearchBar';
import SortSelect from '@/components/abdelrahman/SortSelect';
import type { Category, Product } from '@/components/abdelrahman/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'All products' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Page numbers to show: 1 … 4 5 6 … 10 */
function pageNumbers(current: number, last: number): (number | '…')[] {
  const set = new Set([1, last, current - 1, current, current + 1].filter((p) => p >= 1 && p <= last));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('…');
    out.push(p);
  });
  return out;
}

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
  const current = categories.find((c) => c.slug === values.category);
  const title = values.search ? `Results for “${values.search}”` : current?.name ?? 'All products';
  const from = data.total === 0 ? 0 : (page - 1) * data.limit + 1;
  const to = Math.min(page * data.limit, data.total);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Products', href: '/products' }, ...(current ? [{ label: current.name }] : [])]} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {data.total === 0 ? 'No products' : `Showing ${from}–${to} of ${data.total} products`}
          </p>
        </div>
        <Suspense>
          <SortSelect value={values.sort} />
        </Suspense>
      </div>

      {/* Category chips — quick filter */}
      <div className="flex flex-wrap gap-2">
        {[{ id: 'all', slug: '', name: 'All' }, ...categories].map((c) => {
          const active = (values.category ?? '') === c.slug;
          const q = new URLSearchParams(query);
          q.delete('page');
          if (c.slug) q.set('category', c.slug);
          else q.delete('category');
          return (
            <Link key={c.id} href={`/products?${q}`}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                active ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}>
              {c.name}
            </Link>
          );
        })}
      </div>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-36 lg:self-start">
          <SearchBar categories={categories} values={values} />
        </aside>

        <section className="space-y-8">
          {error ? (
            <div className="card border-red-200 bg-red-50 p-6 text-red-700">{error}</div>
          ) : (
            <ProductGrid products={data.items} categories={categories} columns={3} />
          )}

          {pages > 1 && (
            <nav className="flex flex-wrap items-center justify-center gap-2" aria-label="Pagination">
              {page > 1 && <Link href={pageLink(page - 1)} className="btn btn-outline">Previous</Link>}
              {pageNumbers(page, pages).map((p, i) =>
                p === '…' ? (
                  <span key={`gap-${i}`} className="px-2 text-slate-400">…</span>
                ) : (
                  <Link key={p} href={pageLink(p)} aria-current={p === page ? 'page' : undefined}
                    className={`grid h-10 min-w-10 place-items-center rounded-xl px-3 text-sm font-semibold ${
                      p === page ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white hover:bg-slate-50'
                    }`}>
                    {p}
                  </Link>
                ),
              )}
              {page < pages && <Link href={pageLink(page + 1)} className="btn btn-outline">Next</Link>}
            </nav>
          )}
        </section>
      </div>

      <p className="text-xs text-slate-400">Server-rendered (SSR) at {new Date().toISOString()}</p>
    </div>
  );
}
