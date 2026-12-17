// Home page (shared, owner Abdelrahman). Rendering: SSG — static content, built once.
import Link from 'next/link';

export const dynamic = 'force-static';

const AREAS = [
  { title: 'Browse products', text: 'Search the catalog and see live stock.', href: '/products' },
  { title: 'Your cart', text: 'Add products and check out.', href: '/cart' },
  { title: 'Your orders', text: 'Follow payments and deliveries.', href: '/orders' },
  { title: 'Top rated', text: 'What other customers love.', href: '/top-rated' },
  { title: 'Track a parcel', text: 'Enter your tracking number.', href: '/shipping-info' },
  { title: 'Support', text: 'Chat live with our team.', href: '/support' },
];

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-[var(--brand)] p-8 text-white">
        <h1 className="text-3xl font-bold">CS425 Shop</h1>
        <p className="mt-2 max-w-xl text-blue-100">
          A service-oriented e-commerce platform: NestJS microservices behind an API gateway, and a Next.js frontend.
        </p>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {AREAS.map((a) => (
          <Link key={a.href} href={a.href} className="rounded-lg border border-slate-200 bg-white p-5 hover:shadow">
            <h2 className="font-semibold">{a.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{a.text}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
