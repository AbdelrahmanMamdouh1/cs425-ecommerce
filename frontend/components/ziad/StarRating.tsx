// Shows a rating as 5 stars (e.g. 4.3 → ★★★★☆). Works in server AND client components (no hooks).
// The filled part is drawn with a clipped overlay so half-stars are visible.

export default function StarRating({
  value,
  size = 'text-base',
  label,
}: {
  value: number;
  size?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(5, value));
  const percent = (clamped / 5) * 100;

  return (
    <span
      className={`relative inline-block leading-none ${size}`}
      role="img"
      aria-label={label ?? `${clamped.toFixed(1)} out of 5 stars`}
      title={`${clamped.toFixed(1)} / 5`}
    >
      <span className="text-slate-300">★★★★★</span>
      <span className="absolute inset-0 overflow-hidden whitespace-nowrap text-amber-500" style={{ width: `${percent}%` }}>
        ★★★★★
      </span>
    </span>
  );
}

/** Formats a date for review lists, e.g. "20 Dec 2026". */
export function formatReviewDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
