// Rendering: SSG — because categories almost never change, so the page is built once at build time and
// served as a static HTML file (fastest possible, no server work per visitor).
import Link from 'next/link';
import { SERVER_API_URL } from '@/lib/server-api';
import type { Category } from '@/components/abdelrahman/types';

export const dynamic = 'force-static';

async function getCategories(): Promise<Category[]> {
  try {
    const res = await fetch(`${SERVER_API_URL}/categories`, { cache: 'force-cache' });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return []; // backend not running during the build → still produce a page
  }
}

export default async function CategoriesPage() {
  const categories = await getCategories();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Categories</h1>
      {categories.length === 0 ? (
        <p className="text-slate-500">No categories yet.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/products?category=${c.slug}`} className="block rounded-lg border border-slate-200 bg-white p-5 hover:shadow">
                <h2 className="font-semibold">{c.name}</h2>
                <p className="mt-1 text-sm text-slate-600">{c.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-400">Static page (SSG) — built at {new Date().toISOString()}</p>
    </div>
  );
}
