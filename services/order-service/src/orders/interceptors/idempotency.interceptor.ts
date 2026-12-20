import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, of, tap } from 'rxjs';

const TTL_MS = 10 * 60 * 1000; // 10 minutes

interface CacheEntry {
  body: unknown;
  expiresAt: number;
}

// CUSTOM INTERCEPTOR: double-click protection for POST /orders.
// If the client sends "Idempotency-Key", the first response for (user + key) is cached for 10 minutes.
// A repeat with the same key returns that cached response WITHOUT calling the handler again,
// so a double click never creates two orders.
//
// Limitation: the cache lives in this process's memory. With several instances (or after a restart)
// it is not shared; in production you would store it in Redis or MongoDB with a TTL index.
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly cache = new Map<string, CacheEntry>();

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const header = request.headers['idempotency-key'];
    if (typeof header !== 'string' || header.trim() === '') {
      return next.handle(); // no header -> normal behaviour
    }

    this.cleanup();
    const key = `${request.user?.sub ?? 'anonymous'}:${header.trim()}`;
    const hit = this.cache.get(key);
    if (hit) {
      return of(hit.body); // BEFORE the handler: answer from the cache
    }

    // AFTER the handler: remember the successful response (errors are not cached, so the user can retry).
    return next.handle().pipe(
      tap((body) => this.cache.set(key, { body, expiresAt: Date.now() + TTL_MS })),
    );
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache) {
      if (entry.expiresAt <= now) this.cache.delete(key);
    }
  }
}
