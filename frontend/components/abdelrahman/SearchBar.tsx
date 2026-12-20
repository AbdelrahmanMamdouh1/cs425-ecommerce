// Search + filters as a plain GET form: submitting it changes the URL (?search=...), and the SSR page
// re-renders on the server with the new searchParams. Works even with JavaScript disabled.
import type { Category } from './types';

interface Props {
  categories: Category[];
  values: { search?: string; category?: string; minPrice?: string; maxPrice?: string; sort?: string };
}

export default function SearchBar({ categories, values }: Props) {
  const input = 'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';
  return (
    <form method="get" action="/products" className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3">
      <input name="search" defaultValue={values.search} placeholder="Search products…" className={`${input} min-w-48 flex-1`} />
      <select name="category" defaultValue={values.category ?? ''} className={input}>
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.id} value={c.slug}>{c.name}</option>
        ))}
      </select>
      <input name="minPrice" type="number" min={0} defaultValue={values.minPrice} placeholder="Min" className={`${input} w-24`} />
      <input name="maxPrice" type="number" min={0} defaultValue={values.maxPrice} placeholder="Max" className={`${input} w-24`} />
      <select name="sort" defaultValue={values.sort ?? 'newest'} className={input}>
        <option value="newest">Newest</option>
        <option value="price_asc">Price: low → high</option>
        <option value="price_desc">Price: high → low</option>
      </select>
      <button className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white">Search</button>
    </form>
  );
}
