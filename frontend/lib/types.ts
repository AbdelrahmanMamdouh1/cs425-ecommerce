// Shared frontend types (base). Put your own types in components/<your-name>/ or next to your pages.
export interface NavLink {
  href: string;
  label: string;
  adminOnly?: boolean;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
