import { Injectable, MessageEvent } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Observable, Subject, filter, interval, map, merge } from 'rxjs';

export type ReviewEventType = 'review.created' | 'review.deleted';

/** One event published by ReviewsService. Only viewers of `productId` receive it. */
export interface ReviewEvent {
  productId: string;
  type: ReviewEventType;
  data: unknown;
}

// REAL-TIME (Server-Sent Events): the "radio station" of review-service.
// - ReviewsService calls emit() after a review is created or deleted.
// - Every open SSE connection (GET /reviews/stream/:productId) subscribes with stream(productId)
//   and only receives the events of ITS product, plus a "ping" every SSE_HEARTBEAT_MS.
// The Subject lives in the memory of this one service instance. With several instances each one
// would have its own Subject, so events would have to go through Redis pub/sub or a message broker.
@Injectable()
export class ReviewEventsService {
  private readonly events$ = new Subject<ReviewEvent>();
  private readonly heartbeatMs: number;

  constructor(config: ConfigService) {
    const value = Number(config.get('SSE_HEARTBEAT_MS') ?? 15000);
    this.heartbeatMs = Number.isFinite(value) && value >= 1000 ? value : 15000;
  }

  /** Publish an event to every viewer of event.productId. */
  emit(event: ReviewEvent): void {
    this.events$.next(event);
  }

  /**
   * The Observable returned by the @Sse() route. Nest writes each value as
   *   event: <type>
   *   data: <JSON>
   * and unsubscribes (stopping the interval) when the browser disconnects.
   */
  stream(productId: string): Observable<MessageEvent> {
    const reviewEvents = this.events$.pipe(
      filter((event) => event.productId === productId), // product A never sees product B's events
      map((event): MessageEvent => ({ type: event.type, data: event.data as object })),
    );

    // Heartbeat: proxies and free hosting close idle connections; a tiny event keeps the stream open.
    const heartbeat = interval(this.heartbeatMs).pipe(
      map((): MessageEvent => ({ type: 'ping', data: { t: new Date().toISOString() } })),
    );

    return merge(reviewEvents, heartbeat);
  }
}
