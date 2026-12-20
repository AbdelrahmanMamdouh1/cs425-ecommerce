// Rendering: ISR — because product details change rarely: pages are pre-built and served as static HTML,
// and regenerated in the background at most every 60 s. Stock and reviews change often, so they are
// NOT baked into the HTML: they stream in live (LiveStock = long polling, LiveReviews = Ziad's SSE).
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SERVER_API_URL } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import AddToCartButton from '@/components/abdelrahman/AddToCartButton';
import LiveStock from '@/components/abdelrahman/LiveStock';
import { formatPrice, type Product } from '@/components/abdelrahman/types';
import LiveReviews from '@/components/ziad/LiveReviews';
import WishlistButton from '@/components/ziad/WishlistButton';

export const revalidate = 60;
export const dynamicParams = true; // products not pre-built are generated on first visit, then cached

/** Pre-build the 12 newest products at build time (empty list if the backend is not running). */
export async function generateStaticParams() {
  try {
    const res = await fetch(`${SERVER_API_URL}/products?limit=12`, { next: { revalidate: 60 } });
    if (!res.ok) return [];
    const data: Paginated<Product> = await res.json();
    return data.items.map((p) => ({ id: p.id }));
  } catch {
    return [];
  }
}

/** 'missing' → 404 page; 'unavailable' → catalog down (network error or 5xx) → friendly message instead of a crash. */
async function getProduct(id: string): Promise<Product | 'missing' | 'unavailable'> {
  try {
    const res = await fetch(`${SERVER_API_URL}/products/${id}`, { next: { revalidate: 60 } });
    if (res.status === 404 || res.status === 400) return 'missing';
    if (!res.ok) return 'unavailable';
    return (await res.json()) as Product;
  } catch {
    return 'unavailable';
  }
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getProduct(id);
  if (product === 'missing') notFound();
  if (product === 'unavailable') {
    return (
      <div className="space-y-4">
        <Link href="/products" className="text-sm text-[var(--brand)]">← All products</Link>
        <p className="text-slate-600">This product can't be loaded right now. Please try again in a minute.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Link href="/products" className="text-sm text-[var(--brand)]">← All products</Link>
      <article className="grid gap-8 md:grid-cols-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.images[0] ?? 'https://picsum.photos/seed/placeholder/600/450'}
          alt={product.name}
          className="w-full rounded-lg border border-slate-200 object-cover"
        />
        <div className="space-y-4">
          <h1 className="text-3xl font-bold">{product.name}</h1>
          <p className="text-2xl font-semibold text-[var(--brand)]">{formatPrice(product.price)}</p>
          {product.isActive ? (
            <>
              <LiveStock productId={product.id} />
              <div className="flex flex-wrap items-center gap-3">
                <AddToCartButton productId={product.id} />
                <WishlistButton productId={product.id} />
              </div>
            </>
          ) : (
            <p className="rounded bg-slate-100 px-3 py-2 text-slate-600">This product is no longer sold.</p>
          )}
          <p className="whitespace-pre-line text-slate-700">{product.description}</p>
        </div>
      </article>
      <LiveReviews productId={product.id} />
      <p className="text-xs text-slate-400">Page generated (ISR) at {new Date().toISOString()} · refreshed at most every 60 s</p>
    </div>
  );
}
