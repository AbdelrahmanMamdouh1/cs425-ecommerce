import { MessageEvent } from '@nestjs/common';
import { ReviewEventsService } from '../src/reviews/review-events.service';

const config = { get: () => '1000' } as any; // heartbeat every 1 s in this test

describe('ReviewEventsService (SSE)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('a stream receives only the events of its own product', () => {
    const service = new ReviewEventsService(config);
    const received: MessageEvent[] = [];
    const subscription = service.stream('product-A').subscribe((e) => received.push(e));

    service.emit({ productId: 'product-B', type: 'review.created', data: { x: 'B' } });
    service.emit({ productId: 'product-A', type: 'review.created', data: { x: 'A' } });
    service.emit({ productId: 'product-A', type: 'review.deleted', data: { reviewId: 'r1' } });

    expect(received).toEqual([
      { type: 'review.created', data: { x: 'A' } },
      { type: 'review.deleted', data: { reviewId: 'r1' } },
    ]);
    subscription.unsubscribe();
  });

  it('sends a "ping" every SSE_HEARTBEAT_MS and stops after unsubscribe', () => {
    const service = new ReviewEventsService(config);
    const received: MessageEvent[] = [];
    const subscription = service.stream('product-A').subscribe((e) => received.push(e));

    jest.advanceTimersByTime(2500);
    expect(received).toHaveLength(2);
    expect(received[0].type).toBe('ping');
    expect(received[0].data).toEqual({ t: expect.any(String) });

    subscription.unsubscribe(); // the browser disconnected
    jest.advanceTimersByTime(5000);
    expect(received).toHaveLength(2);
  });

  it('falls back to 15 s for an invalid heartbeat value', () => {
    const service = new ReviewEventsService({ get: () => 'abc' } as any);
    const received: MessageEvent[] = [];
    const subscription = service.stream('p').subscribe((e) => received.push(e));
    jest.advanceTimersByTime(14999);
    expect(received).toHaveLength(0);
    jest.advanceTimersByTime(1);
    expect(received).toHaveLength(1);
    subscription.unsubscribe();
  });
});
