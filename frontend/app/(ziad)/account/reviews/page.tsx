// Rendering: SSR — because "my reviews" are personal and must be current on every visit:
// the server renders the page on each request with the user's token cookie (npm run build marks it ƒ Dynamic).
import Link from 'next/link';
import { requireUser } from '@/lib/server-auth';
import { serverFetch } from '@/lib/server-api';
import DeleteReviewButton from '@/components/ziad/DeleteReviewButton';
import StarRating, { formatReviewDate } from '@/components/ziad/StarRating';
import type { Review } from '@/components/ziad/types';

export const dynamic = 'force-dynamic';

export default async function MyReviewsPage() {
  const user = await requireUser(); // redirects to /login when logged out

  let reviews: Review[] = [];
  let error: string | null = null;
  try {
    reviews = await serverFetch<Review[]>('/reviews/mine');
  } catch (e) {
    error = e instanceof Error ? e.message : 'Could not load your reviews';
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My reviews</h1>
        <p className="mt-1 text-slate-600">
          {user.name}, these are the reviews you wrote ({reviews.length}).
        </p>
      </div>

      {error && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {!error && reviews.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-600">
          You have not written any reviews yet.{' '}
          <Link href="/review-guidelines" className="text-[var(--brand)] underline">
            Read the review guidelines
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {reviews.map((review) => (
            <li key={review.id} className="flex flex-wrap items-start gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <StarRating value={review.rating} />
                  <span className="font-medium">{review.title}</span>
                </div>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{review.comment}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatReviewDate(review.createdAt)} ·{' '}
                  <Link href={`/products/${review.productId}`} className="text-[var(--brand)] underline">
                    View product
                  </Link>
                </p>
              </div>
              <DeleteReviewButton reviewId={review.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
