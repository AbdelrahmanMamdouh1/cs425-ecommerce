// Owned by Abdelrahman. The shared Navbar shows these links automatically.
import type { NavLink } from '@/lib/types';

export const navLinks: NavLink[] = [
  { href: '/products', label: 'Products' },
  { href: '/categories', label: 'Categories' },
  { href: '/admin/products', label: 'Manage products', adminOnly: true },
  { href: '/admin/inventory', label: 'Inventory', adminOnly: true },
];
