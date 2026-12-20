// LONG POLLING — the heart of Abdelrahman's real-time feature.
//
// A long-poll request asks "has stock changed since version N?". If not yet, the server does NOT answer
// immediately: it parks the request here as a "waiter" until either
//   (a) the stock changes → notify() wakes the waiter → the client gets the new stock instantly, or
//   (b) LONG_POLL_TIMEOUT_MS (25 s) pass → the client gets {changed:false} and immediately asks again.
// Waiting costs no CPU: it is just a pending Promise; Node keeps serving other requests.
// Waiters live in memory, so this works for ONE service instance (with several instances you would
// broadcast changes through Redis pub/sub).
import { Injectable, Logger } from '@nestjs/common';

interface Waiter {
  resolve: (changed: boolean) => void;
  timer: NodeJS.Timeout;
}

export interface Registration {
  /** Resolves true when notified, false when the timeout passes. */
  promise: Promise<boolean>;
  /** Removes the waiter (client disconnected, or the answer was already known). */
  cancel: () => void;
}

const ANY = '*'; // key for the admin dashboard: "any product changed"

@Injectable()
export class StockWatchService {
  private readonly logger = new Logger(StockWatchService.name);
  private readonly waiters = new Map<string, Set<Waiter>>();

  /** Wait for a change of one product (productId) or of any product (null). */
  register(productId: string | null, timeoutMs: number): Registration {
    const key = productId ?? ANY;
    let waiter!: Waiter;
    const promise = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.remove(key, waiter);
        resolve(false);
      }, timeoutMs);
      waiter = { resolve, timer };
    });
    if (!this.waiters.has(key)) this.waiters.set(key, new Set());
    this.waiters.get(key)!.add(waiter);
    this.logger.debug(`waiting: ${this.count()} request(s)`);
    return {
      promise,
      cancel: () => {
        clearTimeout(waiter.timer);
        this.remove(key, waiter);
        waiter.resolve(false); // settle the promise so nothing stays pending
      },
    };
  }

  /** Called after every stock change: wakes everyone waiting for this product and the dashboard. */
  notify(productId: string): void {
    for (const key of [productId, ANY]) {
      const set = this.waiters.get(key);
      if (!set) continue;
      for (const waiter of set) {
        clearTimeout(waiter.timer);
        waiter.resolve(true);
      }
      this.waiters.delete(key);
    }
  }

  /** Number of parked requests (shown in logs; proves disconnected clients are cleaned up). */
  count(): number {
    let total = 0;
    for (const set of this.waiters.values()) total += set.size;
    return total;
  }

  private remove(key: string, waiter: Waiter): void {
    const set = this.waiters.get(key);
    if (!set) return;
    set.delete(waiter);
    if (set.size === 0) this.waiters.delete(key);
  }
}
