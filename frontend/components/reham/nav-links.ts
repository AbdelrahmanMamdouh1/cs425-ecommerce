// Owned by Reham. Add links to YOUR pages here — the shared Navbar shows them automatically.
// Example: { href: '/my-page', label: 'My page' }   Admin-only: { href: '/admin/x', label: 'X', adminOnly: true }
import type { NavLink } from '@/lib/types';

export const navLinks: NavLink[] = [
  { href: '/orders', label: 'Orders' },
  { href: '/best-sellers', label: 'Best sellers' },
  { href: '/payment-methods', label: 'Payment methods' },
  { href: '/admin/webhooks', label: 'Webhooks', adminOnly: true },
];
