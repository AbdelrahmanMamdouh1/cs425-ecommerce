import { ConflictException, ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { JwtPayload } from '../src/common/auth/jwt-payload.interface';
import { OrderClient } from '../src/payments/clients/order.client';
import { PaymentsService } from '../src/payments/payments.service';
import { Payment, PaymentStatus } from '../src/payments/schemas/payment.schema';
import { WebhookDispatcherService } from '../src/webhooks/webhook-dispatcher.service';

const user: JwtPayload = { sub: 'user-1', email: 'u@test.com', name: 'User', role: 'customer' };
const ORDER_ID = '6660aa11bb22cc33dd44ee55';
const exec = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });

describe('PaymentsService', () => {
  let service: PaymentsService;
  const paymentModel = { findOne: jest.fn(), create: jest.fn(), findById: jest.fn(), findOneAndUpdate: jest.fn() };
  const orders = { getOrder: jest.fn() };
  const dispatcher = { dispatch: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    dispatcher.dispatch.mockResolvedValue(undefined);
    paymentModel.findOne.mockReturnValue(exec(null));
    paymentModel.create.mockImplementation(async (data: object) => ({ id: 'pay-1', ...data }));
    const moduleRef = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getModelToken(Payment.name), useValue: paymentModel },
        { provide: OrderClient, useValue: orders },
        { provide: WebhookDispatcherService, useValue: dispatcher },
      ],
    }).compile();
    service = moduleRef.get(PaymentsService);
  });

  describe('create', () => {
    it('takes the amount from the order (C8), never from the client', async () => {
      orders.getOrder.mockResolvedValue({ id: ORDER_ID, userId: 'user-1', status: 'PENDING_PAYMENT', total: 619.98 });
      const { payment, created } = await service.create(user, ORDER_ID);
      expect(created).toBe(true);
      expect(paymentModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ orderId: ORDER_ID, userId: 'user-1', amount: 619.98, currency: 'EGP', status: 'PENDING' }),
      );
      expect((payment as unknown as { amount: number }).amount).toBe(619.98);
    });

    it('rejects another user\'s order with 403', async () => {
      orders.getOrder.mockResolvedValue({ id: ORDER_ID, userId: 'someone-else', status: 'PENDING_PAYMENT', total: 10 });
      await expect(service.create(user, ORDER_ID)).rejects.toBeInstanceOf(ForbiddenException);
      expect(paymentModel.create).not.toHaveBeenCalled();
    });

    it('rejects an order that is not payable with 409', async () => {
      orders.getOrder.mockResolvedValue({ id: ORDER_ID, userId: 'user-1', status: 'PAID', total: 10 });
      await expect(service.create(user, ORDER_ID)).rejects.toBeInstanceOf(ConflictException);
    });

    it('accepts a retry after PAYMENT_FAILED', async () => {
      orders.getOrder.mockResolvedValue({ id: ORDER_ID, userId: 'user-1', status: 'PAYMENT_FAILED', total: 10 });
      await expect(service.create(user, ORDER_ID)).resolves.toMatchObject({ created: true });
    });

    it('returns the existing PENDING payment instead of creating a second one', async () => {
      orders.getOrder.mockResolvedValue({ id: ORDER_ID, userId: 'user-1', status: 'PENDING_PAYMENT', total: 10 });
      const existing = { id: 'pay-existing', status: PaymentStatus.PENDING };
      paymentModel.findOne.mockReturnValue(exec(existing));
      await expect(service.create(user, ORDER_ID)).resolves.toEqual({ payment: existing, created: false });
      expect(paymentModel.create).not.toHaveBeenCalled();
    });
  });

  describe('confirm', () => {
    const pending = { _id: 'p1', id: 'p1', status: PaymentStatus.PENDING } as never;

    it('success -> SUCCEEDED and dispatches payment.succeeded without waiting', async () => {
      const updated = {
        id: 'p1',
        orderId: ORDER_ID,
        amount: 619.98,
        currency: 'EGP',
        status: PaymentStatus.SUCCEEDED,
      };
      paymentModel.findOneAndUpdate.mockReturnValue(exec(updated));
      await expect(service.confirm(pending, 'success')).resolves.toBe(updated);
      expect(paymentModel.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ status: PaymentStatus.PENDING });
      expect(dispatcher.dispatch).toHaveBeenCalledWith('payment.succeeded', {
        paymentId: 'p1',
        orderId: ORDER_ID,
        amount: 619.98,
        currency: 'EGP',
        status: 'SUCCEEDED',
      });
    });

    it('failure -> FAILED with the simulated reason and dispatches payment.failed', async () => {
      const updated = {
        id: 'p1',
        orderId: ORDER_ID,
        amount: 5,
        currency: 'EGP',
        status: PaymentStatus.FAILED,
        failureReason: 'Card declined (simulated)',
      };
      paymentModel.findOneAndUpdate.mockReturnValue(exec(updated));
      await service.confirm(pending, 'failure');
      expect(paymentModel.findOneAndUpdate.mock.calls[0][1].$set.failureReason).toBe('Card declined (simulated)');
      expect(dispatcher.dispatch).toHaveBeenCalledWith(
        'payment.failed',
        expect.objectContaining({ failureReason: 'Card declined (simulated)', status: 'FAILED' }),
      );
    });

    it('confirming twice -> 409 (the atomic PENDING check finds nothing)', async () => {
      paymentModel.findOneAndUpdate.mockReturnValue(exec(null));
      await expect(service.confirm(pending, 'success')).rejects.toBeInstanceOf(ConflictException);
      expect(dispatcher.dispatch).not.toHaveBeenCalled();
    });
  });
});
