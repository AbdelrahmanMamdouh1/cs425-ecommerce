import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-slate-600">This page may not be built yet.</p>
      <Link href="/" className="mt-4 inline-block text-[var(--brand)]">Back to the home page</Link>
    </div>
  );
}
