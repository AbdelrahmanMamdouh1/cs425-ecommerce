'use client';
// PLACEHOLDER (base code). Owner: Ziad Walid — replace this file with the real SSE live-reviews component.
// Abdelrahman's product page renders <LiveReviews productId={...} />.

export default function LiveReviews({ productId }: { productId: string }) {
  return (
    <section className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">
      Live reviews for product {productId} — coming soon (Ziad, SSE).
    </section>
  );
}
