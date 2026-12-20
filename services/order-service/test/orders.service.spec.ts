import { BadRequestException, ConflictException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { JwtPayload } from '../src/common/auth/jwt-payload.interface';
import { CartClient } from '../src/orders/clients/cart.client';
import { InventoryClient } from '../src/orders/clients/inventory.client';
import { NotificationClient } from '../src/orders/clients/notification.client';
import { ShippingClient } from '../src/orders/clients/shipping.client';
import { OrderStatus } from '../src/orders/constants/order-status';
import { CreateOrderDto } from '../src/orders/dto/create-order.dto';
import { PaymentWebhookDto } from '../src/orders/dto/payment-webhook.dto';
import { OrdersService } from '../src/orders/orders.service';
import { Order } from '../src/orders/schemas/order.schema';
import { ProcessedWebhookEvent } from '../src/orders/schemas/processed-webhook-event.schema';

const user: JwtPayload = { sub: 'user-1', email: 'u@test.com', name: 'User', role: 'customer' };
const dto: CreateOrderDto = {
  shippingMethod: 'EXPRESS',
  shippingAddress: { fullName: 'Test User', line1: '12 Nile St', city: 'Cairo', country: 'EG', phone: '+201000000000' },
};
const cartWithItems = {
  userId: 'user-1',
  items: [
    { productId: 'p1', name: 'Blue T-Shirt', price: 249.99, quantity: 2 },
    { productId: 'p2', name: 'Mug', price: 10.005, quantity: 1 },
  ],
  subtotal: 510,
};
const METHODS = [
  { code: 'STANDARD', name: 'Standard', price: 50, etaDays: 5 },
  { code: 'EXPRESS', name: 'Express', price: 120, etaDays: 2 },
];

// A fake Mongoose document: plain fields + save() that returns itself.
function fakeOrder(fields: Partial<Order> & { id?: string } = {}) {
  const id = fields.id ?? new Types.ObjectId().toHexString();
  const doc: Record<string, unknown> = {
    id,
    userId: 'user-1',
    items: cartWithItems.items,
    total: 619.98,
    shippingMethod: 'EXPRESS',
    shippingAddress: dto.shippingAddress,
    status: OrderStatus.PENDING_PAYMENT,
    statusHistory: [],
    ...fields,
  };
  doc.save = jest.fn().mockImplementation(async () => doc);
  return doc as never as Order & { id: string; save: jest.Mock; statusHistory: unknown[] };
}

const exec = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });

describe('OrdersService', () => {
  let service: OrdersService;
  const orderModel = { create: jest.fn(), findById: jest.fn() };
  const processedModel = { exists: jest.fn(), create: jest.fn() };
  const cart = { getCart: jest.fn(), clear: jest.fn() };
  const inventory = { reserve: jest.fn(), commit: jest.fn(), release: jest.fn() };
  const shipping = { getMethods: jest.fn(), createShipment: jest.fn() };
  const notifications = { notify: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    cart.clear.mockResolvedValue(undefined);
    shipping.getMethods.mockResolvedValue(METHODS);
    inventory.reserve.mockResolvedValue(undefined);
    inventory.release.mockResolvedValue(undefined);
    inventory.commit.mockResolvedValue(undefined);
    notifications.notify.mockResolvedValue(undefined);
    processedModel.exists.mockReturnValue(exec(null));
    processedModel.create.mockResolvedValue({});

    const moduleRef = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getModelToken(Order.name), useValue: orderModel },
        { provide: getModelToken(ProcessedWebhookEvent.name), useValue: processedModel },
        { provide: CartClient, useValue: cart },
        { provide: InventoryClient, useValue: inventory },
        { provide: ShippingClient, useValue: shipping },
        { provide: NotificationClient, useValue: notifications },
      ],
    }).compile();
    service = moduleRef.get(OrdersService);
  });

  describe('checkout', () => {
    it('rejects an empty cart with 400 and calls nothing else', async () => {
      cart.getCart.mockResolvedValue({ userId: 'user-1', items: [], subtotal: 0 });
      await expect(service.checkout(user, dto)).rejects.toThrow(new BadRequestException('Cart is empty'));
      expect(inventory.reserve).not.toHaveBeenCalled();
      expect(orderModel.create).not.toHaveBeenCalled();
    });

    it('rejects an unknown shipping method with 400', async () => {
      cart.getCart.mockResolvedValue(cartWithItems);
      shipping.getMethods.mockResolvedValue([METHODS[0]]);
      await expect(service.checkout(user, dto)).rejects.toBeInstanceOf(BadRequestException);
      expect(inventory.reserve).not.toHaveBeenCalled();
    });

    it('returns the inventory 409 to the user and saves nothing', async () => {
      cart.getCart.mockResolvedValue(cartWithItems);
      inventory.reserve.mockRejectedValue(new ConflictException({ message: 'Insufficient stock for product p1', productId: 'p1' }));
      await expect(service.checkout(user, dto)).rejects.toBeInstanceOf(ConflictException);
      expect(orderModel.create).not.toHaveBeenCalled();
      expect(cart.clear).not.toHaveBeenCalled();
    });

    it('happy path: reserves with the pre-generated id, saves correct totals, clears cart, notifies', async () => {
      cart.getCart.mockResolvedValue(cartWithItems);
      orderModel.create.mockImplementation(async (data: Record<string, unknown>) => ({ ...data, id: String(data._id) }));

      const order = (await service.checkout(user, dto)) as unknown as Record<string, unknown>;

      const createArg = orderModel.create.mock.calls[0][0];
      expect(inventory.reserve).toHaveBeenCalledWith(createArg._id.toHexString(), [
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 1 },
      ]);
      expect(createArg).toMatchObject({
        userId: 'user-1',
        subtotal: 509.99, // 2*249.99 + 10.005, rounded to 2 decimals
        shippingFee: 120,
        total: 629.99,
        status: OrderStatus.PENDING_PAYMENT,
      });
      expect(createArg.statusHistory[0]).toMatchObject({ status: OrderStatus.PENDING_PAYMENT, note: 'Order created' });
      expect(cart.clear).toHaveBeenCalledWith('user-1');
      expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'ORDER_CREATED' }));
      expect(order.total).toBe(629.99);
    });

    it('compensates: releases the reservation if saving the order fails', async () => {
      cart.getCart.mockResolvedValue(cartWithItems);
      orderModel.create.mockRejectedValue(new Error('db down'));
      await expect(service.checkout(user, dto)).rejects.toThrow('db down');
      const reservedId = inventory.reserve.mock.calls[0][0];
      expect(inventory.release).toHaveBeenCalledWith(reservedId);
    });

    it('still succeeds when clearing the cart fails', async () => {
      cart.getCart.mockResolvedValue(cartWithItems);
      cart.clear.mockRejectedValue(new Error('cart down'));
      orderModel.create.mockImplementation(async (data: Record<string, unknown>) => ({ ...data, id: String(data._id) }));
      await expect(service.checkout(user, dto)).resolves.toBeDefined();
    });
  });

  describe('transition and cancel', () => {
    it('rejects an invalid transition with 409', async () => {
      const order = fakeOrder({ status: OrderStatus.PENDING_PAYMENT });
      await expect(service.transition(order as never, OrderStatus.DELIVERED, 'x')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('records a valid transition in statusHistory', async () => {
      const order = fakeOrder({ status: OrderStatus.PAID });
      await service.transition(order as never, OrderStatus.SHIPPED, 'in transit');
      expect(order.status).toBe(OrderStatus.SHIPPED);
      expect(order.statusHistory).toHaveLength(1);
      expect(order.save).toHaveBeenCalled();
    });

    it('cancels an unpaid order and releases its stock', async () => {
      const order = fakeOrder({ status: OrderStatus.PENDING_PAYMENT });
      await service.cancel(order as never, user);
      expect(inventory.release).toHaveBeenCalledWith(order.id);
      expect(order.status).toBe(OrderStatus.CANCELLED);
    });

    it('refuses to cancel a paid order with 409', async () => {
      const order = fakeOrder({ status: OrderStatus.PAID });
      await expect(service.cancel(order as never, user)).rejects.toBeInstanceOf(ConflictException);
      expect(inventory.release).not.toHaveBeenCalled();
    });
  });

  describe('handlePaymentEvent (webhook)', () => {
    const orderId = new Types.ObjectId().toHexString();
    const paymentId = new Types.ObjectId().toHexString();
    const event = (type: 'payment.succeeded' | 'payment.failed'): PaymentWebhookDto => ({
      id: 'evt-1',
      type,
      createdAt: new Date().toISOString(),
      data: {
        paymentId,
        orderId,
        amount: 619.98,
        currency: 'EGP',
        status: type === 'payment.succeeded' ? 'SUCCEEDED' : 'FAILED',
        ...(type === 'payment.failed' ? { failureReason: 'Card declined (simulated)' } : {}),
      },
    });

    it('ignores a duplicate eventId (processed once)', async () => {
      processedModel.exists.mockReturnValue(exec({ _id: 'x' }));
      await expect(service.handlePaymentEvent(event('payment.succeeded'))).resolves.toEqual({
        received: true,
        duplicate: true,
      });
      expect(orderModel.findById).not.toHaveBeenCalled();
      expect(inventory.commit).not.toHaveBeenCalled();
    });

    it('payment.succeeded: PAID, commits stock, creates the shipment, notifies, records the event', async () => {
      const order = fakeOrder({ id: orderId });
      orderModel.findById.mockReturnValue(exec(order));
      shipping.createShipment.mockResolvedValue({ id: 'ship-1', trackingNumber: 'TRK-1', status: 'CREATED' });

      await expect(service.handlePaymentEvent(event('payment.succeeded'))).resolves.toEqual({ received: true });

      expect(order.status).toBe(OrderStatus.PAID);
      expect(order.paymentId).toBe(paymentId);
      expect(inventory.commit).toHaveBeenCalledWith(orderId);
      expect(shipping.createShipment).toHaveBeenCalledWith(
        expect.objectContaining({ orderId, userId: 'user-1', methodCode: 'EXPRESS' }),
      );
      expect(order.trackingNumber).toBe('TRK-1');
      expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'ORDER_PAID' }));
      expect(processedModel.create).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'evt-1' }));
    });

    it('a retry after a failure repeats only the missing steps (no second shipment)', async () => {
      const order = fakeOrder({ id: orderId, status: OrderStatus.PAID, paymentId, shipmentId: 'ship-1' });
      orderModel.findById.mockReturnValue(exec(order));
      await service.handlePaymentEvent(event('payment.succeeded'));
      expect(order.statusHistory).toHaveLength(0); // status change skipped
      expect(shipping.createShipment).not.toHaveBeenCalled();
      expect(inventory.commit).toHaveBeenCalled();
    });

    it('throws (-> 500, Payment retries) and does NOT record the event when a step fails', async () => {
      const order = fakeOrder({ id: orderId });
      orderModel.findById.mockReturnValue(exec(order));
      shipping.createShipment.mockRejectedValue(new Error('Shipping service unavailable'));
      await expect(service.handlePaymentEvent(event('payment.succeeded'))).rejects.toThrow();
      expect(processedModel.create).not.toHaveBeenCalled();
    });

    it('payment.failed: PAYMENT_FAILED, releases stock, notifies', async () => {
      const order = fakeOrder({ id: orderId });
      orderModel.findById.mockReturnValue(exec(order));
      await service.handlePaymentEvent(event('payment.failed'));
      expect(order.status).toBe(OrderStatus.PAYMENT_FAILED);
      expect(inventory.release).toHaveBeenCalledWith(orderId);
      expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'ORDER_PAYMENT_FAILED' }));
    });
  });
});
