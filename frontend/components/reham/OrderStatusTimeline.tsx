// The order's statusHistory as a vertical timeline (server component).
import StatusBadge from './StatusBadge';
import { formatDate, type StatusHistoryEntry } from './types';

export default function OrderStatusTimeline({ history }: { history: StatusHistoryEntry[] }) {
  return (
    <ol className="relative ml-2 border-l border-slate-300">
      {history.map((h, i) => (
        <li key={`${h.status}-${i}`} className="mb-4 ml-4">
          <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-[var(--brand)]" />
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={h.status} />
            <time className="text-xs text-slate-500">{formatDate(h.at)}</time>
          </div>
          {h.note && <p className="mt-1 text-sm text-slate-600">{h.note}</p>}
        </li>
      ))}
    </ol>
  );
}
