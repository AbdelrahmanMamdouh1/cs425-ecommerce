'use client';
// BASE FILE (shared, owner Abdelrahman) — do not modify. Add your links in components/<your-name>/nav-links.ts.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getUser, logout } from '@/lib/auth';
import type { NavLink, SessionUser } from '@/lib/types';
import { navLinks as abdelrahman } from '@/components/abdelrahman/nav-links';
import { navLinks as reham } from '@/components/reham/nav-links';
import { navLinks as retaj } from '@/components/retaj/nav-links';
import { navLinks as ziad } from '@/components/ziad/nav-links';
import { navLinks as zain } from '@/components/zain/nav-links';
import NotificationBell from '@/components/zain/NotificationBell';

const ALL_LINKS: NavLink[] = [...abdelrahman, ...reham, ...retaj, ...ziad, ...zain];

export default function Navbar() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);

  // Read the cookie after mount (avoids a server/client mismatch).
  useEffect(() => setUser(getUser()), []);

  const links = ALL_LINKS.filter((l) => !l.adminOnly || user?.role === 'admin');

  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        <Link href="/" className="text-lg font-bold text-[var(--brand)]">
          CS425 Shop
        </Link>
        <div className="flex flex-1 flex-wrap items-center gap-3 text-sm">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-slate-600 hover:text-[var(--brand)]">
              {l.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-3 text-sm">
          {user ? (
            <>
              <NotificationBell />
              <span className="text-slate-600">
                {user.name}
                {user.role === 'admin' && <span className="ml-1 rounded bg-amber-100 px-1.5 text-xs text-amber-800">admin</span>}
              </span>
              <button
                className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-100"
                onClick={() => {
                  logout();
                  setUser(null);
                  router.push('/');
                  router.refresh();
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="hover:text-[var(--brand)]">Log in</Link>
              <Link href="/register" className="rounded bg-[var(--brand)] px-3 py-1 text-white">Sign up</Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
