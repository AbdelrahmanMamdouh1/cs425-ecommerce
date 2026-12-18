'use client';
// Small form to look up another tracking number: navigates to /track/<number> (a new SSR request).
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function TrackForm({ initial = '' }: { initial?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const trackingNo = value.trim();
        if (trackingNo) router.push(`/track/${encodeURIComponent(trackingNo)}`);
      }}
      className="flex flex-wrap gap-2"
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="TRK-20261220-7KQ2ZD"
        className="w-72 rounded border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
        aria-label="Tracking number"
      />
      <button type="submit" className="rounded bg-[var(--brand)] px-4 py-2 text-sm text-white">
        Track
      </button>
    </form>
  );
}
