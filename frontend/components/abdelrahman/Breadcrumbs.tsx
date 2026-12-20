// "Home › Products › …" trail shown at the top of Abdelrahman's pages.
import Link from 'next/link';
import { ChevronRightIcon } from '@/components/shared/icons';

export default function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
      <ol className="flex flex-wrap items-center gap-1.5">
        {[{ label: 'Home', href: '/' }, ...items].map((item, i, all) => (
          <li key={`${item.label}-${i}`} className="flex items-center gap-1.5">
            {item.href && i < all.length - 1 ? (
              <Link href={item.href} className="hover:text-brand-600">{item.label}</Link>
            ) : (
              <span aria-current="page" className="font-medium text-ink">{item.label}</span>
            )}
            {i < all.length - 1 && <ChevronRightIcon className="h-3.5 w-3.5 text-slate-300" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}
