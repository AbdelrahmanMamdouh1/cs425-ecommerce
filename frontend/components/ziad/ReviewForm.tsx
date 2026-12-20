'use client';
// Form to write a review (shown inside LiveReviews only for logged-in users).
// After a successful POST the review is NOT added to the list here: it comes back through the SSE stream,
// exactly like for every other viewer. That proves the real-time path works.
import { useState } from 'react';
import { ApiError, clientFetch } from '@/lib/api';

const LABELS = ['', 'Very poor', 'Poor', 'Average', 'Good', 'Excellent'];

export default function ReviewForm({ productId }: { productId: string }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating === 0) {
      setError('Choose a rating from 1 to 5 stars');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await clientFetch('/reviews', {
        method: 'POST',
        body: JSON.stringify({ productId, rating, title: title.trim(), comment: comment.trim() }),
      });
      setDone(true);
      setRating(0);
      setTitle('');
      setComment('');
    } catch (err) {
      // 409 "You already reviewed this product", 400 validation messages, 404, 502 ...
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not send your review');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">
        Thanks! Your review was published and appears in the live list.
      </p>
    );
  }

  const shown = hover || rating;

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <h3 className="font-semibold">Write a review</h3>

      <div className="flex items-center gap-2">
        <div className="flex" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
              onClick={() => setRating(star)}
              onMouseEnter={() => setHover(star)}
              className={`text-2xl leading-none ${star <= shown ? 'text-amber-500' : 'text-slate-300'}`}
            >
              ★
            </button>
          ))}
        </div>
        <span className="text-sm text-slate-600">{LABELS[shown]}</span>
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title (3–80 characters)"
        minLength={3}
        maxLength={80}
        required
        className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
      />
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="What did you like or dislike? (10–1000 characters)"
        minLength={10}
        maxLength={1000}
        required
        rows={3}
        className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={busy}
        className="rounded bg-[var(--brand)] px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {busy ? 'Sending…' : 'Publish review'}
      </button>
    </form>
  );
}
