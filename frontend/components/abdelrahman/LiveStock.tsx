'use client';
// REAL-TIME (long polling) — live stock badge for one product.
// Loop: ask "changed since version N?" → the server holds the request up to 25 s → on an answer, update the
// badge and immediately ask again. On a network error wait 3 s and retry. Leaving the page aborts the request.
import { useEffect, useRef, useState } from 'react';
import { API_URL } from '@/lib/api';
import type { ProductChanges, StockView } from './types';

interface Props {
  productId: string;
  initial?: StockView | null;
  /** Optional: called with every new stock value (ProductPurchase uses it to disable "Add to cart"). */
  onStockChange?: (stock: StockView) => void;
}

export default function LiveStock({ productId, initial, onStockChange }: Props) {
  const [stock, setStock] = useState<StockView | null>(initial ?? null);
  const [online, setOnline] = useState(true);
  // Keep the latest callback in a ref, so a new function from the parent does not restart the polling loop.
  const callback = useRef(onStockChange);
  callback.current = onStockChange;
  useEffect(() => {
    if (stock) callback.current?.(stock);
  }, [stock]);

  useEffect(() => {
    const controller = new AbortController();
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const opts = { signal: controller.signal, cache: 'no-store' as const };

    async function loop() {
      let version: number | null = null;
      while (!controller.signal.aborted) {
        try {
          if (version === null) {
            // 1) current stock (answers immediately)
            const res: Response = await fetch(`${API_URL}/inventory/${productId}`, opts);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const current: StockView = await res.json();
            setStock(current);
            version = current.version;
          } else {
            // 2) long poll: the server answers when version changes, or after ~25 s with changed:false
            const res: Response = await fetch(`${API_URL}/inventory/${productId}/changes?sinceVersion=${version}`, opts);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data: ProductChanges = await res.json();
            if (data.changed) {
              version = data.stock.version;
              setStock(data.stock);
            }
          }
          setOnline(true);
        } catch {
          if (controller.signal.aborted) return;
          setOnline(false);
          await sleep(3000); // network error → wait, then retry
        }
      }
    }
    loop();
    return () => controller.abort(); // leaving the page closes the request → the server cleans up its waiter
  }, [productId]);

  if (!stock) {
    return <span className="text-sm text-slate-500">{online ? 'Checking stock…' : 'Stock unavailable (retrying)'}</span>;
  }
  const color = !stock.inStock
    ? 'bg-red-100 text-red-800'
    : stock.lowStock
      ? 'bg-amber-100 text-amber-800'
      : 'bg-green-100 text-green-800';
  const text = !stock.inStock ? 'Out of stock' : stock.lowStock ? `Only ${stock.available} left` : `In stock (${stock.available})`;
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className={`rounded-full px-3 py-1 font-medium ${color}`}>{text}</span>
      <span className={`h-2 w-2 rounded-full ${online ? 'bg-green-500 animate-pulse' : 'bg-slate-400'}`} title={online ? 'Live' : 'Reconnecting'} />
    </span>
  );
}
