'use client';
// BASE FILE (shared, owner Abdelrahman). Students: add your links in components/<your-name>/nav-links.ts —
// they appear automatically in the category strip below the main header (and in the mobile menu).
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clientFetch } from '@/lib/api';
import { getUser, logout } from '@/lib/auth';
import type { NavLink, SessionUser } from '@/lib/types';
import { navLinks as abdelrahman } from '@/components/abdelrahman/nav-links';
import { navLinks as reham } from '@/components/reham/nav-links';
import { navLinks as retaj } from '@/components/retaj/nav-links';
import { navLinks as ziad } from '@/components/ziad/nav-links';
import { navLinks as zain } from '@/components/zain/nav-links';
import NotificationBell from '@/components/zain/NotificationBell';
import { CART_UPDATED } from './events';
import { BagIcon, CartIcon, CloseIcon, HeartIcon, MenuIcon, SearchIcon, UserIcon } from './icons';

const ALL_LINKS: NavLink[] = [...abdelrahman, ...reham, ...retaj, ...ziad, ...zain];

/** Shopping links an admin does not need (the admin manages the shop; customers keep seeing them). */
const HIDDEN_FOR_ADMIN = new Set(['/products', '/categories', '/wishlist']);


export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  // Read the cookie after mount (avoids a server/client mismatch).
  useEffect(() => setUser(getUser()), []);

  // Close the menus whenever the page changes.
  useEffect(() => {
    setMenuOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  // Close the account dropdown on a click outside it.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  // Cart badge: ask Zain's cart-service (GET /cart → itemCount) on every page change and after "Add to cart".
  const loadCart = useCallback(() => {
    if (!getUser()) return setCartCount(0);
    clientFetch<{ itemCount?: number }>('/cart')
      .then((c) => setCartCount(c.itemCount ?? 0))
      .catch(() => setCartCount(0));
  }, []);
  useEffect(loadCart, [loadCart, pathname]);
  useEffect(() => {
    window.addEventListener(CART_UPDATED, loadCart);
    return () => window.removeEventListener(CART_UPDATED, loadCart);
  }, [loadCart]);

  const isAdmin = user?.role === 'admin';
  const links = ALL_LINKS.filter((l) => (isAdmin ? !HIDDEN_FOR_ADMIN.has(l.href) : !l.adminOnly));
  const isActive = (href: string) => pathname === href || (href !== '/' && pathname.startsWith(href + '/'));

  function signOut() {
    logout();
    setUser(null);
    setCartCount(0);
    router.push('/');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      {/* Announcement bar */}
      <div className="bg-ink text-center text-xs text-slate-200">
        <p className="container-page py-2">
          Live stock on every product · Secure checkout · <Link href="/support" className="font-semibold text-white underline-offset-2 hover:underline">Chat with support</Link>
        </p>
      </div>

      {/* Main row: menu, logo, search, actions */}
      <div className="container-page flex h-16 items-center gap-3 sm:gap-6">
        <button className="btn-ghost -ml-2 rounded-lg p-2 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
          <MenuIcon />
        </button>

        <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-extrabold text-ink">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white">
            <BagIcon className="h-5 w-5" />
          </span>
          <span className="hidden sm:inline">Shop Easily</span>
        </Link>

        {/* Search: a plain GET form → /products?search=... (the SSR products page does the search) */}
        <form action="/products" method="get" className="relative hidden flex-1 md:block" role="search">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input key={pathname} name="search" type="search" placeholder="Search for products, brands and more…"
            className="input rounded-full bg-slate-50 pl-10" aria-label="Search products" />
        </form>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/products" className="btn-ghost rounded-full p-2 md:hidden" aria-label="Search">
            <SearchIcon />
          </Link>
          {user && <NotificationBell />}
          {!isAdmin && (
            <Link href="/wishlist" className="btn-ghost hidden rounded-full p-2 sm:inline-flex" aria-label="Wishlist" title="Wishlist">
              <HeartIcon />
            </Link>
          )}
          <Link href="/cart" className="btn-ghost relative rounded-full p-2" aria-label={`Cart (${cartCount} items)`} title="Cart">
            <CartIcon />
            {cartCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </Link>

          {user ? (
            <div className="relative" ref={accountRef}>
              <button onClick={() => setAccountOpen((o) => !o)} className="btn-ghost flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3"
                aria-expanded={accountOpen} aria-haspopup="menu">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                  {user.name?.charAt(0).toUpperCase() ?? 'U'}
                </span>
                <span className="hidden max-w-28 truncate text-sm font-medium lg:inline">{user.name}</span>
              </button>
              {accountOpen && (
                <div role="menu" className="card absolute right-0 mt-2 w-60 overflow-hidden p-1 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                    {user.role === 'admin' && <span className="badge mt-1 bg-amber-100 text-amber-800">Admin</span>}
                  </div>
                  {[
                    { href: '/account', label: 'My account' },
                    { href: '/orders', label: 'My orders' },
                    ...(isAdmin ? [] : [{ href: '/wishlist', label: 'Wishlist' }]),
                    { href: '/account/reviews', label: 'My reviews' },
                    { href: '/notifications', label: 'Notifications' },
                    { href: '/support/chat', label: 'Support chat' },
                  ].map((item) => (
                    <Link key={item.href} href={item.href} role="menuitem" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">
                      {item.label}
                    </Link>
                  ))}
                  <button onClick={signOut} role="menuitem" className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className="btn btn-ghost hidden sm:inline-flex">
                <UserIcon className="h-4 w-4" /> Log in
              </Link>
              <Link href="/register" className="btn btn-primary">Sign up</Link>
            </div>
          )}
        </div>
      </div>

      {/* Category strip: every student's links (desktop) */}
      <nav className="hidden border-t border-slate-100 lg:block" aria-label="Shop sections">
        <ul className="container-page flex h-11 items-center gap-1 overflow-x-auto text-sm">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition ${
                  isActive(l.href) ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-ink'
                }`}>
                {l.label}
                {l.adminOnly && <span className="ml-1 text-[10px] font-bold text-amber-600">ADMIN</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-80 max-w-[85%] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
              <span className="font-extrabold text-ink">Shop Easily</span>
              <button className="btn-ghost rounded-lg p-2" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <CloseIcon />
              </button>
            </div>
            <form action="/products" method="get" className="p-4" role="search">
              <input name="search" type="search" placeholder="Search products…" className="input" aria-label="Search products" />
            </form>
            <ul className="flex-1 overflow-y-auto px-2 pb-4">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={`block rounded-lg px-3 py-2.5 text-sm font-medium ${isActive(l.href) ? 'bg-brand-50 text-brand-700' : 'hover:bg-slate-50'}`}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </header>
  );
}
