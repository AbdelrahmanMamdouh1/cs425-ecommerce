// Rendering: CSR — because this is a private admin tool: it needs the admin's token, nothing on it should be
// pre-rendered or indexed, and the table changes as soon as the admin creates, edits or hides a product.
'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import type { Paginated } from '@/lib/types';
import CategoryForm from '@/components/abdelrahman/CategoryForm';
import ProductForm from '@/components/abdelrahman/ProductForm';
import { formatPrice, type Category, type Product } from '@/components/abdelrahman/types';
import { CloseIcon, SearchIcon } from '@/components/shared/icons';

type Status = 'all' | 'active' | 'inactive';
const LIMIT = 20;

export default function AdminProductsPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [data, setData] = useState<Paginated<Product>>({ items: [], total: 0, page: 1, limit: LIMIT });
  const [status, setStatus] = useState<Status>('all');
  const [searchInput, setSearchInput] = useState(''); // what is typed
  const [search, setSearch] = useState(''); // what is searched (on Enter)
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);

  useEffect(() => setAllowed(getUser()?.role === 'admin'), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = new URLSearchParams({ status, page: String(page), limit: String(LIMIT) });
      if (search.trim()) q.set('search', search.trim());
      const [list, cats] = await Promise.all([
        clientFetch<Paginated<Product>>(`/products/admin?${q}`),
        clientFetch<Category[]>('/categories'),
      ]);
      setData(list);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load products');
    } finally {
      setLoading(false);
    }
  }, [status, page, search]);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  async function setActive(p: Product, active: boolean) {
    try {
      if (active) await clientFetch(`/products/${p.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: true }) });
      else await clientFetch(`/products/${p.id}`, { method: 'DELETE' }); // soft delete → isActive:false
      setNotice(active ? `“${p.name}” is back in the shop` : `“${p.name}” hidden from the shop`);
      load();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Action failed');
    }
  }

  function done(message: string) {
    setEditing(null);
    setNotice(message);
    load();
  }

  if (allowed === null) return null;
  if (!allowed) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">Admins only</h1>
        <p className="mt-2 text-slate-500">You need an admin account to manage products.</p>
        <Link href="/login?next=/admin/products" className="btn btn-primary mt-6">Log in as an admin</Link>
      </div>
    );
  }

  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="mt-1 text-3xl font-bold">Products</h1>
          <p className="mt-1 text-sm text-slate-500">{data.total} product(s) · stock is managed on the <Link href="/admin/inventory" className="font-semibold text-brand-600 hover:underline">Inventory</Link> page</p>
        </div>
        <button onClick={() => setEditing('new')} className="btn btn-primary">+ New product</button>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900" role="status">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss"><CloseIcon className="h-4 w-4" /></button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <form onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(searchInput); }} className="relative min-w-56 flex-1">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search by name… (Enter)" className="input pl-9" aria-label="Search products" />
            </form>
            <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-sm">
              {(['all', 'active', 'inactive'] as Status[]).map((s) => (
                <button key={s} onClick={() => { setStatus(s); setPage(1); }}
                  className={`rounded-lg px-3 py-1.5 font-medium capitalize ${status === s ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                  {s === 'inactive' ? 'Hidden' : s}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}

          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Price</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && data.items.length === 0 ? (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-400">Loading…</td></tr>
                ) : data.items.length === 0 ? (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-400">No products.</td></tr>
                ) : (
                  data.items.map((p) => (
                    <tr key={p.id} className={`border-t border-slate-100 hover:bg-slate-50 ${p.isActive ? '' : 'opacity-60'}`}>
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.images[0] ? <img src={p.images[0]} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <span className="h-10 w-10 rounded-lg bg-slate-100" />}
                          <Link href={`/products/${p.id}`} className="font-medium text-ink hover:text-brand-600">{p.name}</Link>
                        </div>
                      </td>
                      <td className="p-3 text-slate-500">{categoryName.get(p.categoryId) ?? '—'}</td>
                      <td className="p-3 font-medium tabular-nums">{formatPrice(p.price)}</td>
                      <td className="p-3">
                        <span className={`badge ${p.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600'}`}>{p.isActive ? 'Active' : 'Hidden'}</span>
                      </td>
                      <td className="space-x-2 whitespace-nowrap p-3 text-right">
                        <button onClick={() => setEditing(p)} className="btn btn-outline px-3 py-1.5">Edit</button>
                        {p.isActive ? (
                          <button onClick={() => confirm(`Hide “${p.name}” from the shop?`) && setActive(p, false)} className="btn px-3 py-1.5 text-red-600 hover:bg-red-50">Hide</button>
                        ) : (
                          <button onClick={() => setActive(p, true)} className="btn px-3 py-1.5 text-green-700 hover:bg-green-50">Restore</button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <div className="flex items-center justify-center gap-3 text-sm">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn btn-outline">Previous</button>
              <span className="text-slate-500">Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="btn btn-outline">Next</button>
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="font-semibold">Categories</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {categories.map((c) => <li key={c.id} className="badge bg-slate-100 text-slate-700">{c.name}</li>)}
            </ul>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <CategoryForm onCreated={(c) => { setCategories((list) => [...list, c]); setNotice(`Category “${c.name}” added`); }} />
            </div>
            <p className="mt-3 text-xs text-slate-400">The public /categories page is static (SSG): new categories appear there after the next build. Product filters show them at once.</p>
          </div>
        </aside>
      </div>

      {/* Create / edit dialog */}
      {editing && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4" onClick={() => setEditing(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="pf-title" className="card w-full max-w-xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h2 id="pf-title" className="text-xl font-bold">{editing === 'new' ? 'New product' : `Edit “${editing.name}”`}</h2>
              <button onClick={() => setEditing(null)} className="btn-ghost rounded-lg p-1" aria-label="Close"><CloseIcon className="h-5 w-5" /></button>
            </div>
            <ProductForm key={editing === 'new' ? 'new' : editing.id} categories={categories}
              product={editing === 'new' ? undefined : editing} onDone={done} onCancel={() => setEditing(null)} />
          </div>
        </div>
      )}
    </div>
  );
}
