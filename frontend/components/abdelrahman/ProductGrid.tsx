// Product cards (server component — no JavaScript sent to the browser).
import Link from 'next/link';
import { formatPrice, type Product } from './types';

export default function ProductGrid({ products }: { products: Product[] }) {
  if (products.length === 0) return <p className="text-slate-500">No products found.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {products.map((p) => (
        <li key={p.id}>
          <Link href={`/products/${p.id}`} className="block overflow-hidden rounded-lg border border-slate-200 bg-white hover:shadow">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.images[0] ?? 'https://picsum.photos/seed/placeholder/400/300'} alt={p.name} className="h-44 w-full object-cover" />
            <div className="p-3">
              <h3 className="font-medium">{p.name}</h3>
              <p className="mt-1 text-sm font-semibold text-[var(--brand)]">{formatPrice(p.price)}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
