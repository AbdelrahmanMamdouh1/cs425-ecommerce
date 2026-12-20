'use client';
// Sort dropdown: changing it updates ?sort= in the URL (keeps the other filters, goes back to page 1);
// the SSR products page then re-renders on the server.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export default function SortSelect({ value }: { value?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function change(sort: string) {
    const q = new URLSearchParams(params.toString());
    q.set('sort', sort);
    q.delete('page');
    router.push(`${pathname}?${q}`);
  }

  return (
    <label className="flex items-center gap-2 text-sm text-slate-500">
      Sort by
      <select value={value ?? 'newest'} onChange={(e) => change(e.target.value)} className="input w-auto py-2 pr-8">
        <option value="newest">Newest</option>
        <option value="price_asc">Price: low to high</option>
        <option value="price_desc">Price: high to low</option>
      </select>
    </label>
  );
}
