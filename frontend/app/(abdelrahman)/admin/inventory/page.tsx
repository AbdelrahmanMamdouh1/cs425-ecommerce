// Rendering: CSR — because this is a private, admin-only, constantly changing dashboard: nothing to
// pre-render or index, the data needs the admin's token, and it updates live in the browser
// (long-polling feed), so the page is rendered entirely on the client.
'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import type { Paginated } from '@/lib/types';
import { formatPrice, type Product, type StockView } from '@/components/abdelrahman/types';
import { useInventoryFeed } from '@/components/abdelrahman/useInventoryFeed';

interface Row {
  product: Product;
  stock: StockView | null;
}

export default function AdminInventoryPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [startAt, setStartAt] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [flash, setFlash] = useState<Set<string>>(new Set());

  useEffect(() => {
    const user = getUser();
    setAllowed(user?.role === 'admin');
  }, []);

  // First load: all products (catalog) + all stock rows (inventory), merged by productId.
  const load = useCallback(async () => {
    setError('');
    try {
      const [products, stock] = await Promise.all([
        clientFetch<Paginated<Product>>('/products?limit=50'),
        clientFetch<{ items: StockView[]; serverTime: number }>('/inventory'),
      ]);
      const byId = new Map(stock.items.map((s) => [s.productId, s]));
      setRows(products.items.map((p) => ({ product: p, stock: byId.get(p.id) ?? null })));
      setStartAt(stock.serverTime);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load inventory');
    }
  }, []);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  // Live updates: merge changed rows and highlight them for 2 s.
  const online = useInventoryFeed(startAt, (changes) => {
    const changed = new Map(changes.map((c) => [c.productId, c]));
    setRows((current) => current.map((r) => (changed.has(r.product.id) ? { ...r, stock: changed.get(r.product.id)! } : r)));
    setFlash(new Set(changed.keys()));
    setTimeout(() => setFlash(new Set()), 2000);
  });

  if (allowed === null) return <p className="text-slate-500">Loading…</p>;
  if (!allowed) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">Admins only</h1>
        <p className="mt-2 text-slate-500">You need an admin account to manage stock.</p>
        <Link href="/login?next=/admin/inventory" className="btn btn-primary mt-6">Log in as an admin</Link>
      </div>
    );
  }

  const visible = lowOnly ? rows.filter((r) => !r.stock || !r.stock.inStock || r.stock.lowStock) : rows;
  const out = rows.filter((r) => !r.stock || !r.stock.inStock).length;
  const low = rows.filter((r) => r.stock?.inStock && r.stock.lowStock).length;
  const units = rows.reduce((sum, r) => sum + (r.stock?.available ?? 0), 0);
  const summary = [
    { label: 'Products', value: rows.length, tone: 'text-ink' },
    { label: 'Units available', value: units, tone: 'text-ink' },
    { label: 'Low stock', value: low, tone: 'text-amber-600' },
    { label: 'Out of stock', value: out, tone: 'text-red-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="mt-1 text-3xl font-bold">Inventory</h1>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} className="h-4 w-4 accent-brand-600" /> Low / out of stock only
          </label>
          <span className="badge flex items-center gap-2 bg-white ring-1 ring-slate-200">
            <span className={`h-2 w-2 rounded-full ${online ? 'animate-pulse bg-green-500' : 'bg-slate-400'}`} />
            {online ? 'Live' : 'Reconnecting…'}
          </span>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {summary.map((s) => (
          <li key={s.label} className="card p-5">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className={`mt-1 text-3xl font-bold tabular-nums ${s.tone}`}>{s.value}</p>
          </li>
        ))}
      </ul>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Price</th>
              <th className="p-3">Quantity</th>
              <th className="p-3">Reserved</th>
              <th className="p-3">Available</th>
              <th className="p-3">Update</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <StockRow key={r.product.id} row={r} highlighted={flash.has(r.product.id)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StockRow({ row, highlighted }: { row: Row; highlighted: boolean }) {
  const { product, stock } = row;
  const [quantity, setQuantity] = useState(String(stock?.quantity ?? 0));
  const [threshold, setThreshold] = useState(String(stock?.lowStockThreshold ?? 5));
  const [status, setStatus] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus('Saving…');
    try {
      await clientFetch(`/inventory/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: Number(quantity), lowStockThreshold: Number(threshold) }),
      });
      setStatus('Saved'); // the table itself updates through the live feed
    } catch (err) {
      setStatus(err instanceof ApiError ? err.message : 'Failed');
    }
  }

  const badge = !stock || !stock.inStock ? 'bg-red-100 text-red-700' : stock.lowStock ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-700';
  return (
    <tr className={`border-t border-slate-100 transition-colors ${highlighted ? 'bg-yellow-100' : 'hover:bg-slate-50'}`}>
      <td className="p-3">
        <Link href={`/products/${product.id}`} className="flex items-center gap-3 font-medium text-ink hover:text-brand-600">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {product.images[0] && <img src={product.images[0]} alt="" className="h-10 w-10 rounded-lg object-cover" />}
          {product.name}
        </Link>
      </td>
      <td className="p-3">{formatPrice(product.price)}</td>
      <td className="p-3">{stock?.quantity ?? 0}</td>
      <td className="p-3">{stock?.reserved ?? 0}</td>
      <td className="p-3"><span className={`badge tabular-nums ${badge}`}>{stock?.available ?? 0}</span></td>
      <td className="p-3">
        <form onSubmit={save} className="flex items-center gap-2">
          <input type="number" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input w-20 px-2 py-1.5" title="Quantity" aria-label="Quantity" />
          <input type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="input w-16 px-2 py-1.5" title="Low-stock threshold" aria-label="Low-stock threshold" />
          <button className="btn btn-primary px-3 py-1.5">Save</button>
          {status && <span className="text-xs text-slate-500">{status}</span>}
        </form>
      </td>
    </tr>
  );
}
