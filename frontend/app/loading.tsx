// Shared (owner Abdelrahman). Loading UI: shown instantly while a dynamic (SSR) page is being rendered on the
// server, e.g. /products with filters or /orders. It is a skeleton of a product grid.
export default function Loading() {
  return (
    <div className="animate-pulse space-y-8" aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        <div className="h-4 w-40 rounded bg-slate-200" />
        <div className="h-8 w-64 rounded bg-slate-200" />
      </div>
      <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="aspect-square bg-slate-200" />
            <div className="space-y-2 p-4">
              <div className="h-3 w-1/3 rounded bg-slate-200" />
              <div className="h-4 w-3/4 rounded bg-slate-200" />
              <div className="h-5 w-1/4 rounded bg-slate-200" />
            </div>
          </li>
        ))}
      </ul>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
