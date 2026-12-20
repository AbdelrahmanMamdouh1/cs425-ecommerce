'use client';
// REAL-TIME (long polling) — admin feed: every stock row that changed since the last answer.
// The cursor is the server's own clock (serverTime), so client/server clock differences don't matter.
import { useEffect, useRef, useState } from 'react';
import { clientFetch } from '@/lib/api';
import type { FeedChanges, StockView } from './types';

export function useInventoryFeed(startAt: number | null, onChanges: (items: StockView[]) => void) {
  const [online, setOnline] = useState(true);
  const callback = useRef(onChanges);
  callback.current = onChanges;

  useEffect(() => {
    if (startAt === null) return; // wait until the first list has loaded
    const controller = new AbortController();
    let since = startAt;

    async function loop() {
      while (!controller.signal.aborted) {
        try {
          const data = await clientFetch<FeedChanges>(`/inventory/changes?since=${since}`, {
            signal: controller.signal,
            cache: 'no-store',
          });
          since = data.serverTime;
          if (data.changed && data.items.length) callback.current(data.items);
          setOnline(true);
        } catch {
          if (controller.signal.aborted) return;
          setOnline(false);
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    }
    loop();
    return () => controller.abort();
  }, [startAt]);

  return online;
}
