'use client';
// LIVE REVIEWS — Ziad's real-time feature, using SERVER-SENT EVENTS (SSE).
//
// Why SSE: reviews only flow ONE way (server → browser). SSE is a normal HTTP response that stays open
// (Content-Type: text/event-stream), goes through the gateway like any request, and the browser's built-in
// EventSource reconnects by itself. WebSockets would add two-way complexity we don't need; polling would
// send repeated requests and add delay; webhooks are server-to-server.
//
// Event flow:
//  1. On mount: load the first page of reviews and the summary with clientFetch.
//  2. Open new EventSource(API_URL + '/reviews/stream/' + productId) — gateway → review-service @Sse route.
//  3. Someone posts a review → review-service saves it and emits "review.created" {review, summary}
//     → every open page for this product prepends the review and replaces the average/count.
//  4. A deletion sends "review.deleted" {reviewId, summary}. "ping" arrives every 15 s (keeps the line open).
//  5. If the connection drops, EventSource reconnects automatically; meanwhile the badge shows "Reconnecting…".
//
// Abdelrahman's ISR product page /products/[id] renders <LiveReviews productId={...} />: the page is static,
// this component adds the live part in the browser.
import { useEffect, useState } from 'react';
import { API_URL, clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import ReviewForm from './ReviewForm';
import StarRating, { formatReviewDate } from './StarRating';
import type {
  Review,
  ReviewCreatedEvent,
  ReviewDeletedEvent,
  ReviewSummary,
  StarKey,
} from './types';

type Status = 'connecting' | 'live' | 'reconnecting' | 'closed';

const EMPTY_SUMMARY = (productId: string): ReviewSummary => ({
  productId,
  average: 0,
  count: 0,
  distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
});

export default function LiveReviews({ productId }: { productId: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<ReviewSummary>(EMPTY_SUMMARY(productId));
  const [status, setStatus] = useState<Status>('connecting');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  // 1) First load (normal HTTP requests).
  useEffect(() => {
    setLoggedIn(Boolean(getUser())); // read the cookie only in the browser (avoids a hydration mismatch)
    let cancelled = false;
    Promise.all([
      clientFetch<{ items: Review[] }>(`/reviews/product/${productId}?limit=10`),
      clientFetch<ReviewSummary>(`/reviews/product/${productId}/summary`),
    ])
      .then(([list, sum]) => {
        if (cancelled) return;
        // Keep events that may have arrived before the first load finished.
        setReviews((live) => mergeById(live, list.items));
        setSummary(sum);
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Could not load reviews'));
    return () => {
      cancelled = true;
    };
  }, [productId]);

  // 2) The live stream.
  useEffect(() => {
    const source = new EventSource(`${API_URL}/reviews/stream/${productId}`);

    source.onopen = () => setStatus('live');
    source.onerror = () => {
      // CONNECTING = the browser is retrying by itself; CLOSED = it gave up (e.g. 400/404 answer).
      setStatus(source.readyState === EventSource.CONNECTING ? 'reconnecting' : 'closed');
    };

    source.addEventListener('review.created', (event) => {
      const data = JSON.parse((event as MessageEvent<string>).data) as ReviewCreatedEvent;
      setReviews((list) => (list.some((r) => r.id === data.review.id) ? list : [data.review, ...list]));
      setSummary(data.summary);
    });

    source.addEventListener('review.deleted', (event) => {
      const data = JSON.parse((event as MessageEvent<string>).data) as ReviewDeletedEvent;
      setReviews((list) => list.filter((r) => r.id !== data.reviewId));
      setSummary(data.summary);
    });

    // "ping" events need no handler: they only keep the connection open.

    return () => source.close(); // leaving the page closes the stream (the server stops its timer)
  }, [productId]);

  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Customer reviews</h2>
        <StatusBadge status={status} />
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="text-center">
          <div className="text-4xl font-bold">{summary.count > 0 ? summary.average.toFixed(1) : '–'}</div>
          <StarRating value={summary.average} size="text-xl" />
          <div className="text-sm text-slate-600">
            {summary.count} review{summary.count === 1 ? '' : 's'}
          </div>
        </div>
        <Distribution summary={summary} />
      </div>

      {loggedIn ? (
        <ReviewForm productId={productId} />
      ) : (
        <p className="text-sm text-slate-600">
          <a href="/login" className="text-[var(--brand)] underline">
            Log in
          </a>{' '}
          to write a review.
        </p>
      )}

      {loadError && <p className="text-sm text-red-600">{loadError}</p>}

      {reviews.length === 0 ? (
        <p className="text-sm text-slate-500">No reviews yet. Be the first!</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {reviews.map((review) => (
            <li key={review.id} className="py-3">
              <div className="flex items-center gap-2">
                <StarRating value={review.rating} />
                <span className="font-medium">{review.title}</span>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{review.comment}</p>
              <p className="mt-1 text-xs text-slate-500">
                {review.userName} · {formatReviewDate(review.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Adds the reviews of `more` that are not already in `list`, keeping newest first. */
function mergeById(list: Review[], more: Review[]): Review[] {
  const seen = new Set(list.map((r) => r.id));
  return [...list, ...more.filter((r) => !seen.has(r.id))].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function StatusBadge({ status }: { status: Status }) {
  const styles: Record<Status, { text: string; className: string }> = {
    connecting: { text: 'Connecting…', className: 'bg-slate-100 text-slate-600' },
    live: { text: '● Live', className: 'bg-green-100 text-green-700' },
    reconnecting: { text: 'Reconnecting…', className: 'bg-amber-100 text-amber-700' },
    closed: { text: 'Offline', className: 'bg-red-100 text-red-700' },
  };
  const { text, className } = styles[status];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>{text}</span>;
}

function Distribution({ summary }: { summary: ReviewSummary }) {
  const stars: StarKey[] = ['5', '4', '3', '2', '1'];
  return (
    <div className="min-w-48 flex-1 space-y-1">
      {stars.map((star) => {
        const count = summary.distribution[star] ?? 0;
        const percent = summary.count > 0 ? (count / summary.count) * 100 : 0;
        return (
          <div key={star} className="flex items-center gap-2 text-xs text-slate-600">
            <span className="w-6">{star}★</span>
            <div className="h-2 flex-1 rounded bg-slate-100">
              <div className="h-2 rounded bg-amber-500" style={{ width: `${percent}%` }} />
            </div>
            <span className="w-6 text-right">{count}</span>
          </div>
        );
      })}
    </div>
  );
}
