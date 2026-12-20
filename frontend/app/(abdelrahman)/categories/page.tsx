// Rendering: SSG — because categories almost never change, so the page is built once at build time and
// served as a static HTML file (fastest possible, no server work per visitor).
import Link from 'next/link';
import { SERVER_API_URL } from '@/lib/server-api';
import Breadcrumbs from '@/components/abdelrahman/Breadcrumbs';
import { ArrowRightIcon } from '@/components/shared/icons';
import { categoryImage, type Category } from '@/components/abdelrahman/types';

export const dynamic = 'force-static';
export const metadata = { title: 'Categories' };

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
    <div className="space-y-8">
      <Breadcrumbs items={[{ label: 'Categories' }]} />
      <div>
        <p className="eyebrow">Browse</p>
        <h1 className="mt-1 text-3xl font-bold">Shop by category</h1>
        <p className="mt-2 text-slate-500">Pick a department to see all of its products.</p>
      </div>

      {categories.length === 0 ? (
        <div className="card p-10 text-center text-slate-500">No categories yet.</div>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/products?category=${c.slug}`} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={categoryImage(c.slug)} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                  <h2 className="text-2xl font-bold text-white">{c.name}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-200">{c.description}</p>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold">
                    Shop now <ArrowRightIcon className="h-4 w-4 transition group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-400">Static page (SSG) — built at {new Date().toISOString()}</p>
    </div>
  );
}
