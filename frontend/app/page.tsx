// Home page (shared, owner Abdelrahman).
// Rendering: ISR — because the home page shows real categories and the newest products: it is served as static
// HTML (fast) and regenerated in the background at most every 60 s, so new products appear without a rebuild.
import Link from 'next/link';
import { SERVER_API_URL } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import ProductGrid from '@/components/abdelrahman/ProductGrid';
import { categoryImage, type Category, type Product } from '@/components/abdelrahman/types';
import { ArrowRightIcon, BoltIcon, ChatIcon, ShieldIcon, StarIcon, TruckIcon } from '@/components/shared/icons';

export const revalidate = 60;

async function getJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${SERVER_API_URL}${path}`, { next: { revalidate: 60 } });
    return res.ok ? ((await res.json()) as T) : fallback;
  } catch {
    return fallback; // backend not running (e.g. during the build) → the page still renders
  }
}

const FEATURES = [
  { icon: BoltIcon, title: 'Live stock', text: 'Stock updates on the product page without refreshing.' },
  { icon: ShieldIcon, title: 'Secure checkout', text: 'Payments confirmed by signed webhooks.' },
  { icon: TruckIcon, title: 'Parcel tracking', text: 'Follow every shipment step by step.' },
  { icon: ChatIcon, title: 'Live support', text: 'Talk to our team in a real-time chat.' },
];

export default async function HomePage() {
  const [categories, newest] = await Promise.all([
    getJson<Category[]>('/categories', []),
    getJson<Paginated<Product>>('/products?limit=8&sort=newest', { items: [], total: 0, page: 1, limit: 8 }),
  ]);
  const heroImages = newest.items.slice(0, 3).map((p) => p.images[0]).filter(Boolean);

  return (
    <div className="space-y-20">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-ink px-6 py-14 text-white sm:px-12 lg:py-20">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-600/40 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="relative grid items-center gap-12 lg:grid-cols-2">
          <div>
            <span className="badge bg-white/10 text-brand-100 ring-1 ring-white/20">New season · {newest.total || 'Fresh'} products</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight text-white sm:text-5xl lg:text-6xl">
              Everything you love, <span className="text-brand-100">in one place.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-slate-300">
              Fashion, electronics, home, sports and beauty — with live stock, secure checkout and tracked delivery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/products" className="btn btn-lg bg-white text-ink hover:bg-slate-100">
                Shop now <ArrowRightIcon />
              </Link>
              <Link href="/categories" className="btn btn-lg border border-white/30 text-white hover:bg-white/10">
                Browse categories
              </Link>
            </div>
          </div>
          {heroImages.length === 3 && (
            <div className="hidden grid-cols-2 gap-4 lg:grid">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroImages[0]} alt="" className="row-span-2 h-full w-full rounded-2xl object-cover" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroImages[1]} alt="" className="aspect-square w-full rounded-2xl object-cover" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroImages[2]} alt="" className="aspect-square w-full rounded-2xl object-cover" />
            </div>
          )}
        </div>
      </section>

      {/* Categories */}
      {categories.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Departments</p>
              <h2 className="section-title mt-1">Shop by category</h2>
            </div>
            <Link href="/categories" className="hidden items-center gap-1 text-sm font-semibold text-brand-600 hover:underline sm:flex">
              All categories <ArrowRightIcon />
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/products?category=${c.slug}`} className="group block text-center">
                  <div className="aspect-square overflow-hidden rounded-2xl bg-slate-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={categoryImage(c.slug)} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                  </div>
                  <p className="mt-3 font-semibold text-ink group-hover:text-brand-600">{c.name}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* New arrivals */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Just landed</p>
            <h2 className="section-title mt-1">New arrivals</h2>
          </div>
          <Link href="/products" className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
            View all <ArrowRightIcon />
          </Link>
        </div>
        <ProductGrid products={newest.items} categories={categories} />
      </section>

      {/* Features */}
      <section className="grid gap-6 rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title}>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
              <Icon className="h-6 w-6" />
            </span>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-slate-500">{text}</p>
          </div>
        ))}
      </section>

      {/* Promo banners */}
      <section className="grid gap-6 md:grid-cols-2">
        <Link href="/top-rated" className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 p-8 text-white">
          <StarIcon className="h-10 w-10" />
          <h3 className="mt-6 text-2xl font-bold text-white">Top rated by customers</h3>
          <p className="mt-2 max-w-xs text-amber-50">See the products with the best reviews.</p>
          <span className="mt-6 inline-flex items-center gap-1.5 font-semibold">
            Explore <ArrowRightIcon className="h-4 w-4 transition group-hover:translate-x-1" />
          </span>
        </Link>
        <Link href="/trending" className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 to-fuchsia-600 p-8 text-white">
          <BoltIcon className="h-10 w-10" />
          <h3 className="mt-6 text-2xl font-bold text-white">Trending right now</h3>
          <p className="mt-2 max-w-xs text-brand-100">The most popular products in the shop right now.</p>
          <span className="mt-6 inline-flex items-center gap-1.5 font-semibold">
            Discover <ArrowRightIcon className="h-4 w-4 transition group-hover:translate-x-1" />
          </span>
        </Link>
      </section>
    </div>
  );
}
