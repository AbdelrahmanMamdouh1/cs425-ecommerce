import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { DeliveryStatus } from '../src/webhooks/schemas/webhook-delivery.schema';
import { backoffMs, WebhookDispatcherService } from '../src/webhooks/webhook-dispatcher.service';
import { signWebhook } from '../src/webhooks/webhook-signer';

const SECRET = 'subscription-secret-123456';

function fakeDelivery() {
  const doc: Record<string, unknown> = {
    id: 'd1',
    eventId: 'evt-1',
    event: 'payment.succeeded',
    subscriptionId: 'sub-1',
    url: 'http://order/webhooks/payments',
    payload: { id: 'evt-1', type: 'payment.succeeded', createdAt: '2026-12-21T10:00:00.000Z', data: { orderId: 'o1' } },
    status: DeliveryStatus.PENDING,
    attempts: 0,
  };
  doc.save = jest.fn().mockResolvedValue(doc);
  return doc as Record<string, any>;
}

describe('WebhookDispatcherService', () => {
  let delivery: Record<string, any>;
  const deliveryModel = { findById: jest.fn(), create: jest.fn(), find: jest.fn(), countDocuments: jest.fn() };
  const subscriptions = { getSecret: jest.fn(), findActiveFor: jest.fn() };
  const http = { post: jest.fn() };
  const config = { get: jest.fn() } as unknown as ConfigService & { get: jest.Mock };
  let dispatcher: WebhookDispatcherService;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    delivery = fakeDelivery();
    deliveryModel.findById.mockImplementation(() => ({ exec: jest.fn().mockResolvedValue(delivery) }));
    subscriptions.getSecret.mockResolvedValue(SECRET);
    config.get.mockReturnValue('4');
    dispatcher = new WebhookDispatcherService(deliveryModel as never, subscriptions as never, http as never, config);
  });

  afterEach(() => {
    dispatcher.onModuleDestroy();
    jest.useRealTimers();
  });

  it('uses exponential back-off 2 s, 4 s, 8 s', () => {
    expect([1, 2, 3].map(backoffMs)).toEqual([2000, 4000, 8000]);
  });

  it('signs exactly the body it sends and marks the delivery DELIVERED on 2xx', async () => {
    http.post.mockReturnValue(of({ status: 200 }));
    await dispatcher.attempt('d1');

    const [url, body, options] = http.post.mock.calls[0];
    expect(url).toBe('http://order/webhooks/payments');
    expect(body).toBe(JSON.stringify(delivery.payload));
    const ts = options.headers['X-Webhook-Timestamp'];
    expect(options.headers['X-Webhook-Signature']).toBe(signWebhook(SECRET, ts, body));
    expect(options.headers['X-Webhook-Id']).toBe('evt-1');
    expect(options.timeout).toBe(5000);

    expect(delivery.status).toBe(DeliveryStatus.DELIVERED);
    expect(delivery.attempts).toBe(1);
    expect(delivery.lastStatusCode).toBe(200);
    expect(delivery.deliveredAt).toBeInstanceOf(Date);
  });

  it('retries with back-off and is FAILED after WEBHOOK_MAX_ATTEMPTS', async () => {
    http.post.mockReturnValue(throwError(() => Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })));

    await dispatcher.attempt('d1');
    expect(delivery.attempts).toBe(1);
    expect(delivery.status).toBe(DeliveryStatus.PENDING);
    expect(delivery.lastError).toBe('ECONNREFUSED');
    expect(delivery.nextRetryAt.getTime() - Date.now()).toBe(2000);

    await jest.advanceTimersByTimeAsync(1999);
    expect(http.post).toHaveBeenCalledTimes(1); // not before 2 s
    await jest.advanceTimersByTimeAsync(1);
    expect(delivery.attempts).toBe(2);

    await jest.advanceTimersByTimeAsync(4000);
    expect(delivery.attempts).toBe(3);

    await jest.advanceTimersByTimeAsync(8000);
    expect(delivery.attempts).toBe(4);
    expect(delivery.status).toBe(DeliveryStatus.FAILED);
    expect(delivery.nextRetryAt).toBeUndefined();

    await jest.advanceTimersByTimeAsync(60000);
    expect(http.post).toHaveBeenCalledTimes(4); // no more attempts after FAILED
  });

  it('treats a non-2xx answer as a failure and stores the status code', async () => {
    http.post.mockReturnValue(of({ status: 500 }));
    await dispatcher.attempt('d1');
    expect(delivery.lastStatusCode).toBe(500);
    expect(delivery.lastError).toBe('HTTP 500');
    expect(delivery.status).toBe(DeliveryStatus.PENDING);
  });

  it('manual retry: only FAILED deliveries, which get a fresh attempt', async () => {
    delivery.status = DeliveryStatus.FAILED;
    delivery.attempts = 4;
    deliveryModel.findById.mockImplementation(() => ({
      exec: jest.fn().mockResolvedValue(delivery),
      select: () => ({ exec: jest.fn().mockResolvedValue(delivery) }),
    }));
    http.post.mockReturnValue(of({ status: 200 }));
    await dispatcher.retryManually('d1');
    expect(delivery.status).toBe(DeliveryStatus.DELIVERED);
    expect(delivery.attempts).toBe(1);

    await expect(dispatcher.retryManually('d1')).rejects.toThrow('Only FAILED deliveries can be retried');
  });

  it('resumes PENDING deliveries on start-up', async () => {
    const overdue = { id: 'd1', nextRetryAt: new Date(Date.now() - 1000) };
    deliveryModel.find.mockReturnValue({ exec: jest.fn().mockResolvedValue([overdue]) });
    http.post.mockReturnValue(of({ status: 204 }));
    await dispatcher.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(0);
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(delivery.status).toBe(DeliveryStatus.DELIVERED);
  });
});
