// Rendering: SSR — because a shipment's status can change at any moment and every tracking number
// is different, so the page is rendered on the server on EVERY request with fresh data.
import TrackForm from '@/components/retaj/TrackForm';
import TrackingTimeline from '@/components/retaj/TrackingTimeline';
import type { TrackingInfo } from '@/components/retaj/types';
import { ApiError, serverFetch } from '@/lib/server-api';

export const dynamic = 'force-dynamic'; // never cache: render on each request

const SEARCH_ONLY = 'search'; // /track/search (navbar link) shows only the lookup form

export default async function TrackPage({ params }: { params: Promise<{ trackingNo: string }> }) {
  const { trackingNo: raw } = await params; // Next.js 15: params is a Promise
  const trackingNo = decodeURIComponent(raw);

  let info: TrackingInfo | null = null;
  let problem: string | null = null;

  if (trackingNo !== SEARCH_ONLY) {
    try {
      // Public endpoint of shipping-service, called from the Next.js server.
      info = await serverFetch<TrackingInfo>(`/shipments/track/${encodeURIComponent(trackingNo)}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        problem = `"${trackingNo}" is not a valid tracking number. It looks like TRK-20261220-7KQ2ZD.`;
      } else if (error instanceof ApiError && error.status === 404) {
        problem = `No shipment found with tracking number ${trackingNo.toUpperCase()}.`;
      } else {
        problem = 'Tracking is temporarily unavailable. Please try again in a minute.';
      }
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Track your order</h1>
        <p className="text-sm text-slate-500">Enter the tracking number from your order confirmation.</p>
      </div>
      <TrackForm initial={trackingNo === SEARCH_ONLY ? '' : trackingNo} />
      {problem && <p className="rounded bg-amber-50 p-4 text-amber-800">{problem}</p>}
      {info && <TrackingTimeline info={info} />}
      {info && <p className="text-xs text-slate-400">Rendered on the server at {new Date().toLocaleString()}</p>}
    </div>
  );
}
