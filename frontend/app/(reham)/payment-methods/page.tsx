// Rendering: SSG — because the list of payment methods is fixed per release: the HTML is generated
// once at build time and served as a static file (npm run build marks it ○ Static).
import { type PaymentMethod } from '@/components/reham/types';
import { SERVER_API_URL } from '@/lib/server-api';

export const dynamic = 'force-static';

async function loadMethods(): Promise<PaymentMethod[]> {
  // A sleeping backend must never break the build: on failure render an empty state.
  try {
    const res = await fetch(`${SERVER_API_URL}/payments/methods`, { cache: 'force-cache' });
    if (!res.ok) return [];
    return (await res.json()) as PaymentMethod[];
  } catch {
    return [];
  }
}

export default async function PaymentMethodsPage() {
  const methods = await loadMethods();
  const builtAt = new Date().toISOString();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Payment methods</h1>

      <section className="rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 p-4 text-sm text-amber-800">
        <p className="font-semibold">This shop runs in TEST MODE.</p>
        <p className="mt-1">
          Payments are handled by a simulated provider. You never enter card details: on the payment page you press
          <b> Pay</b> or <b>Simulate failure</b>. The provider then notifies the shop with a signed webhook, and your
          order is updated immediately.
        </p>
      </section>

      {methods.length === 0 ? (
        <p className="text-slate-500">Payment methods are not available right now.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {methods.map((m) => (
            <li key={m.code} className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{m.name}</h2>
                <span
                  className={`rounded px-2 py-0.5 text-xs ${m.available ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-600'}`}
                >
                  {m.available ? 'Available' : 'Not available'}
                </span>
              </div>
              {m.description && <p className="mt-2 text-sm text-slate-600">{m.description}</p>}
              <p className="mt-2 font-mono text-xs text-slate-400">{m.code}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-400">Static page generated at build time: {builtAt}</p>
    </div>
  );
}
