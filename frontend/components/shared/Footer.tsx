// BASE FILE (shared, owner Abdelrahman). Site footer — links only to pages that exist in this project.
import Link from 'next/link';
import { BagIcon, ChatIcon, ShieldIcon, TruckIcon } from './icons';

const COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Shop',
    links: [
      { href: '/products', label: 'All products' },
      { href: '/categories', label: 'Categories' },
      { href: '/top-rated', label: 'Top rated' },
      { href: '/trending', label: 'Trending' },
      { href: '/best-sellers', label: 'Best sellers' },
    ],
  },
  {
    title: 'Customer care',
    links: [
      { href: '/support', label: 'Help & support' },
      { href: '/track/search', label: 'Track your order' },
      { href: '/shipping-info', label: 'Shipping information' },
      { href: '/payment-methods', label: 'Payment methods' },
      { href: '/review-guidelines', label: 'Review guidelines' },
    ],
  },
  {
    title: 'My account',
    links: [
      { href: '/login', label: 'Log in' },
      { href: '/register', label: 'Create account' },
      { href: '/orders', label: 'My orders' },
      { href: '/wishlist', label: 'Wishlist' },
      { href: '/cart', label: 'Cart' },
    ],
  },
];

const PERKS = [
  { icon: TruckIcon, title: 'Tracked delivery', text: 'Follow every parcel step by step' },
  { icon: ShieldIcon, title: 'Secure payments', text: 'Signed payment webhooks' },
  { icon: ChatIcon, title: 'Live support', text: 'Chat with our team in real time' },
];

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="border-b border-slate-100">
        <ul className="container-page grid gap-6 py-8 sm:grid-cols-3">
          {PERKS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-center gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-ink">{title}</p>
                <p className="text-sm text-slate-500">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Link href="/" className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white">
              <BagIcon className="h-5 w-5" />
            </span>
            Shop Easily
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-6 text-slate-500">
            A microservices e-commerce store built by a five-person team for CS425 Service-Oriented Computing.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h3 className="text-sm font-semibold text-ink">{col.title}</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-slate-500 transition hover:text-brand-600">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-100">
        <p className="container-page py-6 text-xs text-slate-400">
          © {new Date().getFullYear()} Shop Easily · Team project — prices in EGP.
        </p>
      </div>
    </footer>
  );
}
