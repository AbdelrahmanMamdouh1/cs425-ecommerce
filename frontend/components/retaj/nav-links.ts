// Owned by Retaj. Add links to YOUR pages here — the shared Navbar shows them automatically.
// Example: { href: '/my-page', label: 'My page' }   Admin-only: { href: '/admin/x', label: 'X', adminOnly: true }
import type { NavLink } from '@/lib/types';

export const navLinks: NavLink[] = [
  { href: '/support', label: 'Support' },
  { href: '/track/search', label: 'Track order' }, // "search" = show only the lookup form
  { href: '/shipping-info', label: 'Shipping' },
  { href: '/admin/support', label: 'Support console', adminOnly: true },
];
