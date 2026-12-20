// One product card (server component). Used by ProductGrid on the home, products and product pages.
import Link from 'next/link';
import { formatPrice, type Product } from './types';

export const PLACEHOLDER_IMAGE = 'https://picsum.photos/seed/placeholder/800/800';

export default function ProductCard({ product, categoryName }: { product: Product; categoryName?: string }) {
  const [first, second] = product.images;
  return (
    <Link href={`/products/${product.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-square overflow-hidden bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={first ?? PLACEHOLDER_IMAGE} alt={product.name} loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        {/* Second photo fades in on hover, like most shop listings */}
        {second && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={second} alt="" aria-hidden loading="lazy"
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 group-hover:opacity-100" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        {categoryName && <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{categoryName}</p>}
        <h3 className="mt-1 line-clamp-2 font-semibold text-ink group-hover:text-brand-600">{product.name}</h3>
        <p className="mt-auto pt-3 text-lg font-bold text-ink">{formatPrice(product.price)}</p>
      </div>
    </Link>
  );
}
