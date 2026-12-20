// Rendering: SSG — because shipping methods and prices only change with a new release,
// so the HTML is generated ONCE at build time and served as a static file.
import Link from 'next/link';
import type { ShippingMethod } from '@/components/retaj/types';
import { SERVER_API_URL } from '@/lib/server-api';

export const dynamic = 'force-static';

async function getMethods(): Promise<ShippingMethod[]> {
  // try/catch: if the backend is asleep during the build, render an empty state instead of failing.
  try {
    const res = await fetch(`${SERVER_API_URL}/shipping/methods`, { cache: 'force-cache' });
    if (!res.ok) return [];
    return (await res.json()) as ShippingMethod[];
  } catch {
    return [];
  }
}

export default async function ShippingInfoPage() {
  const methods = await getMethods();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Shipping information</h1>
        <p className="text-sm text-slate-500">Our delivery options, prices and delivery times.</p>
      </div>

      {methods.length === 0 ? (
        <p className="rounded bg-amber-50 p-4 text-amber-800">Shipping methods are not available right now.</p>
      ) : (
        <table className="w-full max-w-2xl overflow-hidden rounded-lg border border-slate-200 bg-white text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="px-4 py-2">Method</th>
              <th className="px-4 py-2">Price</th>
              <th className="px-4 py-2">Delivery time</th>
            </tr>
          </thead>
          <tbody>
            {methods.map((m) => (
              <tr key={m.code} className="border-t border-slate-200">
                <td className="px-4 py-2 font-medium">{m.name}</td>
                <td className="px-4 py-2">{m.price === 0 ? 'Free' : `${m.price} EGP`}</td>
                <td className="px-4 py-2">
                  {m.etaDays} {m.etaDays === 1 ? 'day' : 'days'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="text-sm">
        Already ordered?{' '}
        <Link href="/track/search" className="text-[var(--brand)] underline">
          Track your shipment
        </Link>
        .
      </p>
      <p className="text-xs text-slate-400">Generated at build time: {new Date().toLocaleString()}</p>
    </div>
  );
}
