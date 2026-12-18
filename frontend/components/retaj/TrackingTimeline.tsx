// Server component (no 'use client'): rendered to HTML on the server by the SSR page /track/[trackingNo].
import { pretty, SHIPMENT_STEPS, type TrackingInfo } from './types';

export default function TrackingTimeline({ info }: { info: TrackingInfo }) {
  const reached = SHIPMENT_STEPS.indexOf(info.status);
  const eventFor = (step: string) => info.events.find((e) => e.status === step);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <div className="mb-6 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <p>
          <span className="text-slate-500">Tracking number</span>
          <br />
          <span className="font-mono font-semibold">{info.trackingNumber}</span>
        </p>
        <p>
          <span className="text-slate-500">Status</span>
          <br />
          <span className="font-semibold text-[var(--brand)]">{pretty(info.status)}</span>
        </p>
        <p>
          <span className="text-slate-500">Method</span>
          <br />
          {pretty(info.methodCode)}
        </p>
        <p>
          <span className="text-slate-500">Estimated delivery</span>
          <br />
          {new Date(info.estimatedDelivery).toLocaleDateString()}
        </p>
      </div>

      <ol className="relative border-l-2 border-slate-200 pl-6">
        {SHIPMENT_STEPS.map((step, i) => {
          const event = eventFor(step);
          const done = i <= reached;
          return (
            <li key={step} className="mb-6 last:mb-0">
              <span
                className={`absolute -left-[9px] mt-1 h-4 w-4 rounded-full border-2 ${
                  done ? 'border-[var(--brand)] bg-[var(--brand)]' : 'border-slate-300 bg-white'
                }`}
              />
              <p className={`font-medium ${done ? '' : 'text-slate-400'}`}>{pretty(step)}</p>
              {event && (
                <p className="text-sm text-slate-500">
                  {new Date(event.at).toLocaleString()}
                  {event.note && ` — ${event.note}`}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
