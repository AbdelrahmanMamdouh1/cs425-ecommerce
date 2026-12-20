import { ConflictException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { JwtPayload } from '../src/common/auth/jwt-payload.interface';
import { CartClient } from '../src/orders/clients/cart.client';
import { InventoryClient } from '../src/orders/clients/inventory.client';
import { NotificationClient } from '../src/orders/clients/notification.client';
import { ShippingClient } from '../src/orders/clients/shipping.client';
import { OrderStatus } from '../src/orders/constants/order-status';
import { OrdersService } from '../src/orders/orders.service';
import { Order } from '../src/orders/schemas/order.schema';
import { ProcessedWebhookEvent } from '../src/orders/schemas/processed-webhook-event.schema';

// Happy paths for the read endpoints and the internal contracts C8 / C9.
const customer: JwtPayload = { sub: 'user-1', email: 'u@test.com', name: 'User', role: 'customer' };
const admin: JwtPayload = { sub: 'admin-1', email: 'a@test.com', name: 'Admin', role: 'admin' };

// Chainable fake for find().sort().skip().limit().exec()
function findChain<T>(value: T) {
  const chain = { sort: jest.fn(), skip: jest.fn(), limit: jest.fn(), exec: jest.fn().mockResolvedValue(value) };
  chain.sort.mockReturnValue(chain);
  chain.skip.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  return chain;
}

describe('OrdersService queries and internal contracts', () => {
  let service: OrdersService;
  const orderModel = { find: jest.fn(), countDocuments: jest.fn(), findById: jest.fn(), aggregate: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getModelToken(Order.name), useValue: orderModel },
        { provide: getModelToken(ProcessedWebhookEvent.name), useValue: {} },
        { provide: CartClient, useValue: {} },
        { provide: InventoryClient, useValue: {} },
        { provide: ShippingClient, useValue: {} },
        { provide: NotificationClient, useValue: {} },
      ],
    }).compile();
    service = moduleRef.get(OrdersService);
  });

  describe('findById', () => {
    it('returns the order', async () => {
      const order = { id: 'o1' };
      orderModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(order) });
      await expect(service.findById(new Types.ObjectId().toHexString())).resolves.toBe(order);
    });

    it('answers 404 for an unknown or invalid id (no CastError 500)', async () => {
      orderModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
      await expect(service.findById(new Types.ObjectId().toHexString())).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.findById('not-an-id')).rejects.toBeInstanceOf(NotFoundException);
      expect(orderModel.findById).toHaveBeenCalledTimes(1); // the invalid id never reaches MongoDB
    });
  });

  describe('listFor', () => {
    it('a customer only sees their own orders, paginated as {items,total,page,limit}', async () => {
      const chain = findChain([{ id: 'o1' }]);
      orderModel.find.mockReturnValue(chain);
      orderModel.countDocuments.mockReturnValue({ exec: jest.fn().mockResolvedValue(21) });

      const result = await service.listFor(customer, OrderStatus.PAID, 2, 10);

      expect(orderModel.find).toHaveBeenCalledWith({ userId: 'user-1', status: OrderStatus.PAID });
      expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1 });
      expect(chain.skip).toHaveBeenCalledWith(10);
      expect(result).toEqual({ items: [{ id: 'o1' }], total: 21, page: 2, limit: 10 });
    });

    it('an admin sees every order', async () => {
      orderModel.find.mockReturnValue(findChain([]));
      orderModel.countDocuments.mockReturnValue({ exec: jest.fn().mockResolvedValue(0) });
      await service.listFor(admin, undefined, 1, 20);
      expect(orderModel.find).toHaveBeenCalledWith({});
    });
  });

  it('topProducts counts only PAID, SHIPPED and DELIVERED orders', async () => {
    const rows = [{ productId: 'p1', name: 'Blue T-Shirt', unitsSold: 14, revenue: 3499.86 }];
    orderModel.aggregate.mockReturnValue({ exec: jest.fn().mockResolvedValue(rows) });

    await expect(service.topProducts(10)).resolves.toBe(rows);

    const pipeline = orderModel.aggregate.mock.calls[0][0];
    expect(pipeline[0]).toEqual({
      $match: { status: { $in: [OrderStatus.PAID, OrderStatus.SHIPPED, OrderStatus.DELIVERED] } },
    });
    expect(pipeline).toContainEqual({ $limit: 10 });
  });

  it('toInternalSummary returns exactly the C8 shape', () => {
    const createdAt = new Date('2026-12-21T10:00:00Z');
    const order = {
      id: 'o1',
      userId: 'user-1',
      status: OrderStatus.PENDING_PAYMENT,
      total: 619.98,
      items: [{ productId: 'p1', name: 'Blue T-Shirt', price: 249.99, quantity: 2 }],
      createdAt,
      shippingAddress: { fullName: 'not part of C8' },
    };
    expect(service.toInternalSummary(order as never)).toEqual({
      id: 'o1',
      userId: 'user-1',
      status: OrderStatus.PENDING_PAYMENT,
      total: 619.98,
      items: [{ productId: 'p1', name: 'Blue T-Shirt', price: 249.99, quantity: 2 }],
      createdAt,
    });
  });

  describe('updateStatusFromShipping (C9)', () => {
    function orderWith(status: OrderStatus) {
      const doc: Record<string, unknown> = { id: 'o1', status, statusHistory: [] };
      doc.save = jest.fn().mockResolvedValue(doc);
      orderModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(doc) });
      return doc;
    }

    it('PAID -> SHIPPED stores the shipmentId and returns {id,status}', async () => {
      const order = orderWith(OrderStatus.PAID);
      const id = new Types.ObjectId().toHexString();
      await expect(service.updateStatusFromShipping(id, OrderStatus.SHIPPED, 'ship-1')).resolves.toEqual({
        id: 'o1',
        status: OrderStatus.SHIPPED,
      });
      expect(order.shipmentId).toBe('ship-1');
    });

    it('an invalid transition (PENDING_PAYMENT -> DELIVERED) answers 409', async () => {
      orderWith(OrderStatus.PENDING_PAYMENT);
      await expect(
        service.updateStatusFromShipping(new Types.ObjectId().toHexString(), OrderStatus.DELIVERED),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
