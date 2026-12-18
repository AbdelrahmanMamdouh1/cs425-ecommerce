'use client';
/*
 * NotificationBell — Zain's real-time feature: HTTP SHORT POLLING.
 *
 * Why short polling?
 *  - Notifications are not urgent: a delay of up to 10 s is fine for "your order shipped".
 *  - It is the simplest method: ordinary GET requests that work through the gateway, proxies and the
 *    Render free tier, with no connection kept open (long polling, SSE and WebSockets keep one open;
 *    webhooks are server-to-server and cannot reach a browser).
 *  - Each request is tiny: a countDocuments on an indexed field ({userId, read}).
 *  - Cost: one request every 10 s per open tab even when nothing changed. We reduce it by pausing while the
 *    tab is hidden and slowing down to 30 s after an error.
 *
 * Flow:
 *  1. Another service (Order, Shipping, Inventory, Chat) calls POST /internal/notifications → saved with read:false.
 *  2. Every 10 s this component calls GET /api/notifications/unread-count → { count, latestId }.
 *  3. If count went up or latestId changed (not on the first poll), it fetches
 *     GET /api/notifications?limit=1&unreadOnly=true and shows a toast with the title for 5 s.
 *  4. The badge shows count. Clicking the bell opens /notifications ("Mark all as read" → next poll shows 0).
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clientFetch } from '@/lib/api';
import { getToken } from '@/lib/auth';
import type { Paginated } from '@/lib/types';
import type { NotificationItem, UnreadCount } from './types';

export const POLL_INTERVAL_MS = 10_000; // normal polling interval
export const ERROR_INTERVAL_MS = 30_000; // after a failed poll, until the next success
const TOAST_MS = 5_000;

export default function NotificationBell() {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(false);
  const [count, setCount] = useState(0);
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);

  // Refs keep values between polls without re-rendering or restarting the timer.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false); // never run two requests at the same time
  const previous = useRef<UnreadCount | null>(null); // result of the previous poll (null = first poll)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopped = useRef(false);

  const showToast = useCallback((title: string, message: string) => {
    setToast({ title, message });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const schedule = useCallback((delay: number, run: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    if (!stopped.current) timer.current = setTimeout(run, delay);
  }, []);

  const poll = useCallback(async () => {
    // Paused while the tab is hidden: the visibilitychange listener polls again when it is visible.
    if (document.visibilityState === 'hidden') return;
    if (inFlight.current) return;
    if (!getToken()) return; // logged out in the meantime
    inFlight.current = true;
    let nextDelay = POLL_INTERVAL_MS;
    try {
      const current = await clientFetch<UnreadCount>('/notifications/unread-count');
      const before = previous.current;
      const isNew =
        before !== null &&
        current.count > 0 &&
        (current.count > before.count || (current.latestId !== null && current.latestId !== before.latestId));
      previous.current = current;
      setCount(current.count);

      if (isNew) {
        // Something new arrived: fetch the newest unread notification for the toast.
        const latest = await clientFetch<Paginated<NotificationItem>>('/notifications?limit=1&unreadOnly=true');
        const n = latest.items[0];
        if (n) showToast(n.title, n.message);
      }
    } catch {
      nextDelay = ERROR_INTERVAL_MS; // back off until the service answers again
    } finally {
      inFlight.current = false;
      schedule(nextDelay, () => void poll());
    }
  }, [schedule, showToast]);

  useEffect(() => {
    // Start polling only when the token cookie exists.
    if (!getToken()) return;
    setLoggedIn(true);
    stopped.current = false;

    void poll(); // immediately on mount, then every 10 s (scheduled inside poll)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void poll(); // poll at once when the tab comes back
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Clean up on unmount: no timers keep running.
    return () => {
      stopped.current = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timer.current) clearTimeout(timer.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [poll]);

  if (!loggedIn) return null;

  const badge = count > 9 ? '9+' : String(count);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => router.push('/notifications')}
        className="relative rounded-full p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[var(--brand)]"
        aria-label={count > 0 ? `Notifications (${count} unread)` : 'Notifications'}
        title="Notifications"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {count > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[1.1rem] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white">
            {badge}
          </span>
        )}
      </button>

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 w-72 rounded-lg border border-slate-200 bg-white p-4 shadow-lg"
        >
          <div className="flex items-start gap-2">
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--brand)]" />
            <div className="flex-1">
              <p className="font-semibold text-slate-800">{toast.title}</p>
              <p className="mt-0.5 text-sm text-slate-600">{toast.message}</p>
            </div>
            <button className="text-slate-400 hover:text-slate-600" onClick={() => setToast(null)} aria-label="Close">
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
