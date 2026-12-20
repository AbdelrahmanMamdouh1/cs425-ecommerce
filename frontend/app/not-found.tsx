// Shared (owner Abdelrahman). Rendering: static — shown for any unknown URL (and when a page calls notFound()).
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-20 text-center">
      <p className="text-7xl font-extrabold text-brand-600">404</p>
      <h1 className="mt-4 text-3xl font-bold">Page not found</h1>
      <p className="mt-3 text-slate-500">The page you are looking for doesn&apos;t exist or has been moved.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/" className="btn btn-primary">Back to home</Link>
        <Link href="/products" className="btn btn-outline">Browse products</Link>
      </div>
    </div>
  );
}
