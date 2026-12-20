// Product cards (server component — no JavaScript sent to the browser).
import ProductCard from './ProductCard';
import type { Category, Product } from './types';

interface Props {
  products: Product[];
  /** Optional: lets each card show its category name. */
  categories?: Category[];
  /** Columns on large screens. */
  columns?: 3 | 4;
}

export default function ProductGrid({ products, categories = [], columns = 4 }: Props) {
  if (products.length === 0) {
    return (
      <div className="card grid place-items-center px-6 py-16 text-center">
        <p className="text-lg font-semibold text-ink">No products found</p>
        <p className="mt-1 text-sm text-slate-500">Try another search word or remove some filters.</p>
      </div>
    );
  }
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <ul className={`grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 ${columns === 4 ? 'xl:grid-cols-4' : ''}`}>
      {products.map((p) => (
        <li key={p.id}>
          <ProductCard product={p} categoryName={names.get(p.categoryId)} />
        </li>
      ))}
    </ul>
  );
}
