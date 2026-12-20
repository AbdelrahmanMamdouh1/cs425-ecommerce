// Rendering: ISR — because product details change rarely: pages are pre-built and served as static HTML,
// and regenerated in the background at most every 60 s. Stock and reviews change often, so they are
// NOT baked into the HTML: they stream in live (LiveStock inside ProductPurchase = long polling, LiveReviews = Ziad's SSE).
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SERVER_API_URL } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import Breadcrumbs from '@/components/abdelrahman/Breadcrumbs';
import ProductGallery from '@/components/abdelrahman/ProductGallery';
import ProductGrid from '@/components/abdelrahman/ProductGrid';
import ProductPurchase from '@/components/abdelrahman/ProductPurchase';
import { formatPrice, type Category, type Product } from '@/components/abdelrahman/types';
import { ChatIcon, ShieldIcon, TruckIcon } from '@/components/shared/icons';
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

/** Same ISR cache rule for the extra data; on any error the page still renders (without that part). */
async function getJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${SERVER_API_URL}${path}`, { next: { revalidate: 60 } });
    return res.ok ? ((await res.json()) as T) : fallback;
  } catch {
    return fallback;
  }
}

const TRUST = [
  { icon: TruckIcon, title: 'Tracked shipping', text: 'Follow your parcel live', href: '/shipping-info' },
  { icon: ShieldIcon, title: 'Secure payment', text: 'Several payment methods', href: '/payment-methods' },
  { icon: ChatIcon, title: 'Need help?', text: 'Chat with support', href: '/support' },
];

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getProduct(id);
  if (product === 'missing') notFound();
  if (product === 'unavailable') {
    return (
      <div className="card mx-auto max-w-lg space-y-4 p-8 text-center">
        <h1 className="text-xl font-bold">Product unavailable</h1>
        <p className="text-slate-600">This product can't be loaded right now. Please try again in a minute.</p>
        <Link href="/products" className="btn btn-primary">Back to all products</Link>
      </div>
    );
  }

  const categories = await getJson<Category[]>('/categories', []);
  const category = categories.find((c) => c.id === product.categoryId);
  const related = category
    ? (await getJson<Paginated<Product>>(`/products?category=${category.slug}&limit=5`, { items: [], total: 0, page: 1, limit: 5 }))
        .items.filter((p) => p.id !== product.id).slice(0, 4)
    : [];

  return (
    <div className="space-y-12">
      <Breadcrumbs items={[
        { label: 'Products', href: '/products' },
        ...(category ? [{ label: category.name, href: `/products?category=${category.slug}` }] : []),
        { label: product.name },
      ]} />

      <article className="grid gap-10 lg:grid-cols-2">
        <ProductGallery images={product.images} name={product.name} />

        <div className="space-y-6">
          <div>
            {category && (
              <Link href={`/products?category=${category.slug}`} className="eyebrow hover:underline">{category.name}</Link>
            )}
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{product.name}</h1>
            <p className="mt-4 text-3xl font-bold text-ink">{formatPrice(product.price)}</p>
          </div>

          {product.isActive ? (
            <div className="space-y-5 border-y border-slate-200 py-6">
              <ProductPurchase productId={product.id} />
              <WishlistButton productId={product.id} />
            </div>
          ) : (
            <p className="rounded-xl bg-slate-100 px-4 py-3 text-slate-600">This product is no longer sold.</p>
          )}

          <div>
            <h2 className="text-lg font-semibold">Description</h2>
            <p className="mt-2 whitespace-pre-line leading-7 text-slate-600">{product.description}</p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-3">
            {TRUST.map(({ icon: Icon, title, text, href }) => (
              <li key={href}>
                <Link href={href} className="card flex h-full flex-col gap-2 p-4 transition hover:border-brand-200">
                  <Icon className="h-5 w-5 text-brand-600" />
                  <span className="text-sm font-semibold text-ink">{title}</span>
                  <span className="text-xs text-slate-500">{text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </article>

      <section className="card p-6">
        <LiveReviews productId={product.id} />
      </section>

      {related.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-end justify-between">
            <h2 className="section-title">You may also like</h2>
            <Link href={`/products?category=${category!.slug}`} className="text-sm font-semibold text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          <ProductGrid products={related} categories={categories} />
        </section>
      )}

      <p className="text-xs text-slate-400">Page generated (ISR) at {new Date().toISOString()} · refreshed at most every 60 s</p>
    </div>
  );
}
