import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { of } from 'rxjs';
import { PaymentsService } from '../src/payments/payments.service';
import { DeliveryStatus } from '../src/webhooks/schemas/webhook-delivery.schema';
import { WebhookDispatcherService } from '../src/webhooks/webhook-dispatcher.service';
import { WebhookSubscriptionsService } from '../src/webhooks/webhook-subscriptions.service';

const config = (values: Record<string, string>) =>
  ({
    get: (key: string) => values[key],
    getOrThrow: (key: string) => values[key],
  }) as unknown as ConfigService;

describe('WebhookSubscriptionsService', () => {
  const model = { updateOne: jest.fn(), create: jest.fn() };

  beforeEach(() => jest.resetAllMocks());

  it('seeds the order-service subscription from env on start-up (upsert, no duplicates)', async () => {
    model.updateOne.mockReturnValue({ exec: jest.fn().mockResolvedValue({}) });
    const service = new WebhookSubscriptionsService(
      model as never,
      config({ ORDER_WEBHOOK_URL: 'http://order/webhooks/payments', PAYMENT_WEBHOOK_SECRET: 'secret-from-env-123456' }),
    );

    await service.onModuleInit();

    const [filter, update, options] = model.updateOne.mock.calls[0];
    expect(filter).toEqual({ url: 'http://order/webhooks/payments' });
    expect(update.$set).toMatchObject({
      secret: 'secret-from-env-123456',
      events: ['payment.succeeded', 'payment.failed'],
      active: true,
    });
    expect(options).toEqual({ upsert: true });
  });

  it('create() generates a secret when none is given and returns it once', async () => {
    model.create.mockImplementation(async (data: Record<string, unknown>) => ({
      toJSON: () => ({ id: 's1', ...data }),
    }));
    const service = new WebhookSubscriptionsService(model as never, config({}));

    const result = (await service.create({ url: 'http://x/hook', events: ['payment.succeeded'] })) as Record<
      string,
      unknown
    >;

    expect(result.id).toBe('s1');
    expect(typeof result.secret).toBe('string');
    expect((result.secret as string).length).toBeGreaterThanOrEqual(16);
  });
});

describe('WebhookDispatcherService.dispatch', () => {
  it('creates one PENDING delivery per active subscription with its own UUID eventId', async () => {
    const created: Record<string, unknown>[] = [];
    const deliveryModel = {
      create: jest.fn(async (data: Record<string, unknown>) => {
        created.push(data);
        return { id: `d${created.length}` };
      }),
      findById: jest.fn(() => ({ exec: jest.fn().mockResolvedValue(null) })), // attempt() finds nothing to send
    };
    const subscriptions = {
      findActiveFor: jest.fn().mockResolvedValue([
        { id: 'sub-1', url: 'http://order/webhooks/payments' },
        { id: 'sub-2', url: 'http://other/hook' },
      ]),
    };
    const dispatcher = new WebhookDispatcherService(
      deliveryModel as never,
      subscriptions as never,
      { post: jest.fn(() => of({ status: 200 })) } as never,
      config({}),
    );

    await dispatcher.dispatch('payment.succeeded', { orderId: 'o1' });

    expect(subscriptions.findActiveFor).toHaveBeenCalledWith('payment.succeeded');
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({ event: 'payment.succeeded', subscriptionId: 'sub-1', status: DeliveryStatus.PENDING, attempts: 0 });
    expect(created[0].eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(created[0].eventId).not.toBe(created[1].eventId);
    expect(created[0].payload).toMatchObject({ id: created[0].eventId, type: 'payment.succeeded', data: { orderId: 'o1' } });
    dispatcher.onModuleDestroy();
  });
});

describe('PaymentsService simple reads', () => {
  const paymentModel = { findById: jest.fn() };
  const service = new PaymentsService(paymentModel as never, {} as never, {} as never);

  it('listMethods returns MOCK_CARD (available) and CASH_ON_DELIVERY (not available)', () => {
    expect(service.listMethods()).toEqual([
      expect.objectContaining({ code: 'MOCK_CARD', available: true }),
      expect.objectContaining({ code: 'CASH_ON_DELIVERY', available: false }),
    ]);
  });

  it('findById returns the payment, or 404 for unknown / invalid ids', async () => {
    paymentModel.findById.mockReturnValueOnce({ exec: jest.fn().mockResolvedValue({ id: 'p1' }) });
    await expect(service.findById('6665f6a7b8c9d0e1f2a3b4c5')).resolves.toEqual({ id: 'p1' });

    paymentModel.findById.mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(null) });
    await expect(service.findById('6665f6a7b8c9d0e1f2a3b4c5')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.findById('abc')).rejects.toBeInstanceOf(NotFoundException);
  });
});
