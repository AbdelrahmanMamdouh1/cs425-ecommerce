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
      <p>
        Admins only. <Link href="/login" className="text-[var(--brand)]">Log in as an admin</Link>.
      </p>
    );
  }

  const visible = lowOnly ? rows.filter((r) => !r.stock || !r.stock.inStock || r.stock.lowStock) : rows;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Inventory</h1>
        <div className="flex items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low / out of stock only
          </label>
          <span className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${online ? 'animate-pulse bg-green-500' : 'bg-slate-400'}`} />
            {online ? 'Live' : 'Reconnecting…'}
          </span>
        </div>
      </div>
      {error && <p className="text-red-600">{error}</p>}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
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

  const badge = !stock || !stock.inStock ? 'text-red-700' : stock.lowStock ? 'text-amber-700' : 'text-green-700';
  return (
    <tr className={`border-t border-slate-100 transition-colors ${highlighted ? 'bg-yellow-100' : ''}`}>
      <td className="p-3">
        <Link href={`/products/${product.id}`} className="font-medium hover:underline">{product.name}</Link>
      </td>
      <td className="p-3">{formatPrice(product.price)}</td>
      <td className="p-3">{stock?.quantity ?? 0}</td>
      <td className="p-3">{stock?.reserved ?? 0}</td>
      <td className={`p-3 font-semibold ${badge}`}>{stock?.available ?? 0}</td>
      <td className="p-3">
        <form onSubmit={save} className="flex items-center gap-2">
          <input type="number" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-20 rounded border border-slate-300 px-2 py-1" title="Quantity" />
          <input type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-16 rounded border border-slate-300 px-2 py-1" title="Low-stock threshold" />
          <button className="rounded bg-[var(--brand)] px-3 py-1 text-white">Save</button>
          {status && <span className="text-xs text-slate-500">{status}</span>}
        </form>
      </td>
    </tr>
  );
}
