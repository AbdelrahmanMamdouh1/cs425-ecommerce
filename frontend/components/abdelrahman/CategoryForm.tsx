'use client';
// New category form (admin) → POST /categories. 409 = the name already exists.
import { FormEvent, useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';
import type { Category } from './types';

export default function CategoryForm({ onCreated }: { onCreated: (c: Category) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError('');
    try {
      const created = await clientFetch<Category>('/categories', {
        method: 'POST',
        body: JSON.stringify({ name: String(form.get('name')).trim(), description: String(form.get('description') ?? '').trim() }),
      });
      formEl.reset();
      onCreated(created);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the category');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input name="name" required minLength={2} maxLength={60} placeholder="Category name" className="input" aria-label="Category name" />
      <input name="description" maxLength={500} placeholder="Short description (optional)" className="input" aria-label="Category description" />
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <button disabled={busy} className="btn btn-outline w-full">{busy ? 'Adding…' : 'Add category'}</button>
    </form>
  );
}
