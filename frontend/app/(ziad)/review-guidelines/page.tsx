// Rendering: SSG — because the review rules only change when the code changes:
// the page is built ONCE at build time (npm run build marks it ○ Static) and is the fastest to serve.
import { SERVER_API_URL } from '@/lib/server-api';
import StarRating from '@/components/ziad/StarRating';
import type { ReviewGuidelines, StarKey } from '@/components/ziad/types';

export const dynamic = 'force-static';

async function loadGuidelines(): Promise<ReviewGuidelines | null> {
  // try/catch: if review-service is asleep during the build, show an empty state instead of failing the build.
  try {
    const res = await fetch(`${SERVER_API_URL}/reviews/guidelines`, { cache: 'force-cache' });
    if (!res.ok) return null;
    return (await res.json()) as ReviewGuidelines;
  } catch {
    return null;
  }
}

export default async function ReviewGuidelinesPage() {
  const guidelines = await loadGuidelines();
  const stars: StarKey[] = ['5', '4', '3', '2', '1'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Review guidelines</h1>
        <p className="mt-1 text-slate-600">How to write a helpful review, and what each star means.</p>
      </div>

      {!guidelines ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          The guidelines are not available right now. Please try again later.
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-semibold">Rules</h2>
            <ol className="list-decimal space-y-2 pl-5 text-slate-700">
              {guidelines.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-semibold">The star scale</h2>
            <ul className="space-y-2">
              {stars.map((star) => (
                <li key={star} className="flex items-center gap-3">
                  <StarRating value={Number(star)} />
                  <span className="text-slate-700">{guidelines.stars[star]}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
