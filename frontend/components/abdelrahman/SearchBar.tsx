// Search + filters as a plain GET form: submitting it changes the URL (?search=...), and the SSR page
// re-renders on the server with the new searchParams. Works even with JavaScript disabled.
// Shown as a sidebar on the products page.
import Link from 'next/link';
import type { Category } from './types';

interface Props {
  categories: Category[];
  values: { search?: string; category?: string; minPrice?: string; maxPrice?: string; sort?: string };
}

export default function SearchBar({ categories, values }: Props) {
  return (
    <form method="get" action="/products" className="card space-y-6 p-5">
      {/* keep the chosen sort when the filters are applied */}
      {values.sort && <input type="hidden" name="sort" value={values.sort} />}

      <div>
        <label htmlFor="search" className="label">Search</label>
        <input id="search" name="search" type="search" defaultValue={values.search} placeholder="Product name…" className="input" />
      </div>

      <fieldset>
        <legend className="label">Category</legend>
        <div className="space-y-1">
          {[{ id: 'all', slug: '', name: 'All categories' }, ...categories].map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
              <input type="radio" name="category" value={c.slug} defaultChecked={(values.category ?? '') === c.slug}
                className="h-4 w-4 accent-brand-600" />
              {c.name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Price (EGP)</legend>
        <div className="flex items-center gap-2">
          <input name="minPrice" type="number" min={0} defaultValue={values.minPrice} placeholder="Min" className="input" aria-label="Minimum price" />
          <span className="text-slate-400">–</span>
          <input name="maxPrice" type="number" min={0} defaultValue={values.maxPrice} placeholder="Max" className="input" aria-label="Maximum price" />
        </div>
      </fieldset>

      <div className="flex gap-2">
        <button className="btn btn-primary flex-1">Apply filters</button>
        <Link href="/products" className="btn btn-outline">Reset</Link>
      </div>
    </form>
  );
}
