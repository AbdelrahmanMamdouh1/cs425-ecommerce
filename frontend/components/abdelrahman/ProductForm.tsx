'use client';
// Create / edit form for one product (admin). Used by app/(abdelrahman)/admin/products.
// Create → POST /products, then PUT /inventory/:id with the starting stock (inventory-service creates the stock row).
// Edit   → PATCH /products/:id with the changed fields only.
import { FormEvent, useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import type { Category, Product } from './types';

interface Props {
  categories: Category[];
  product?: Product; // undefined = create a new product
  onDone: (message: string) => void;
  onCancel: () => void;
}

export default function ProductForm({ categories, product, onDone, onCancel }: Props) {
  const editing = Boolean(product);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = new FormData(e.currentTarget);
    const images = String(form.get('images') ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (images.length > 5) return setError('At most 5 image URLs.');
    const body = {
      name: String(form.get('name')).trim(),
      description: String(form.get('description') ?? '').trim(),
      price: Number(form.get('price')),
      categoryId: String(form.get('categoryId')),
      images,
    };
    setBusy(true);
    try {
      if (product) {
        await clientFetch(`/products/${product.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        onDone(`“${body.name}” saved`);
      } else {
        const created = await clientFetch<Product>('/products', { method: 'POST', body: JSON.stringify(body) });
        const quantity = Number(form.get('quantity') ?? 0);
        try {
          await clientFetch(`/inventory/${created.id}`, {
            method: 'PUT',
            body: JSON.stringify({ quantity, lowStockThreshold: Number(form.get('lowStockThreshold') ?? 5) }),
          });
          onDone(`“${created.name}” created with ${quantity} in stock`);
        } catch {
          onDone(`“${created.name}” created — set its stock on the Inventory page (inventory service did not answer)`);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the product');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="pf-name" className="label">Name</label>
        <input id="pf-name" name="name" required minLength={2} maxLength={120} defaultValue={product?.name} className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pf-price" className="label">Price (EGP)</label>
          <input id="pf-price" name="price" type="number" required min={0} step="0.01" defaultValue={product?.price} className="input" />
        </div>
        <div>
          <label htmlFor="pf-category" className="label">Category</label>
          <select id="pf-category" name="categoryId" required defaultValue={product?.categoryId ?? ''} className="input">
            <option value="" disabled>Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="pf-description" className="label">Description</label>
        <textarea id="pf-description" name="description" rows={4} maxLength={2000} defaultValue={product?.description} className="input" />
      </div>
      <div>
        <label htmlFor="pf-images" className="label">Image URLs <span className="font-normal text-slate-400">(one per line, max 5)</span></label>
        <textarea id="pf-images" name="images" rows={3} defaultValue={product?.images.join('\n')}
          placeholder="https://picsum.photos/seed/my-product/800/800" className="input font-mono text-xs" />
      </div>
      {!editing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pf-qty" className="label">Starting stock</label>
            <input id="pf-qty" name="quantity" type="number" min={0} defaultValue={10} className="input" />
          </div>
          <div>
            <label htmlFor="pf-threshold" className="label">Low-stock alert at</label>
            <input id="pf-threshold" name="lowStockThreshold" type="number" min={0} defaultValue={5} className="input" />
          </div>
        </div>
      )}
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="btn btn-outline">Cancel</button>
        <button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : editing ? 'Save changes' : 'Create product'}</button>
      </div>
    </form>
  );
}
