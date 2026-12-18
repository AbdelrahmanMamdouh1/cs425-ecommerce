import { BadGatewayException, BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { NotificationClient } from '../src/shipments/clients/notification.client';
import { OrderClient } from '../src/shipments/clients/order.client';
import { ShipmentStatus } from '../src/shipments/constants/shipment-status';
import { TRACKING_NUMBER_REGEX } from '../src/shipments/pipes/tracking-number.pipe';
import { Shipment } from '../src/shipments/schemas/shipment.schema';
import { ShipmentsService } from '../src/shipments/shipments.service';
import { ShippingMethodsService } from '../src/shipping-methods/shipping-methods.service';

/** A fake Mongoose query: chainable .sort/.skip/.limit, resolved with .exec(). */
const query = <T>(result: T) => {
  const q: any = { exec: jest.fn().mockResolvedValue(result) };
  q.sort = jest.fn(() => q);
  q.skip = jest.fn(() => q);
  q.limit = jest.fn(() => q);
  return q;
};

const customer = { sub: 'user-1', email: 'c@x.com', name: 'Customer', role: 'customer' as const };
const otherCustomer = { ...customer, sub: 'user-2' };
const admin = { sub: 'admin-1', email: 'a@x.com', name: 'Support Admin', role: 'admin' as const };

const dto = {
  orderId: '6660aa11bb22cc33dd44ee55',
  userId: 'user-1',
  methodCode: 'EXPRESS',
  address: { fullName: 'Test User', line1: '12 Nile St', city: 'Cairo', country: 'EG', phone: '+201000000000' },
};

function shipmentDoc(overrides: Partial<Shipment> = {}) {
  return {
    _id: new Types.ObjectId(),
    orderId: dto.orderId,
    userId: 'user-1',
    trackingNumber: 'TRK-20261220-7KQ2ZD',
    methodCode: 'EXPRESS',
    address: dto.address,
    status: ShipmentStatus.CREATED,
    events: [{ status: ShipmentStatus.CREATED, note: 'Shipment created', at: new Date() }],
    estimatedDelivery: new Date(),
    ...overrides,
  };
}

describe('ShipmentsService', () => {
  let service: ShipmentsService;
  let model: Record<string, jest.Mock>;
  let methods: { findByCode: jest.Mock };
  let orderClient: { updateStatus: jest.Mock };
  let notifications: { notify: jest.Mock };

  beforeEach(async () => {
    model = {
      findOne: jest.fn(),
      findById: jest.fn(),
      find: jest.fn(),
      countDocuments: jest.fn(),
      create: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };
    methods = { findByCode: jest.fn().mockResolvedValue({ code: 'EXPRESS', etaDays: 2 }) };
    orderClient = { updateStatus: jest.fn().mockResolvedValue(undefined) };
    notifications = { notify: jest.fn().mockResolvedValue(undefined) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ShipmentsService,
        { provide: getModelToken(Shipment.name), useValue: model },
        { provide: ShippingMethodsService, useValue: methods },
        { provide: OrderClient, useValue: orderClient },
        { provide: NotificationClient, useValue: notifications },
      ],
    }).compile();
    service = moduleRef.get(ShipmentsService);
  });

  describe('generateTrackingNumber', () => {
    it('matches TRK-YYYYMMDD-XXXXXX and uses the date', () => {
      const tn = ShipmentsService.generateTrackingNumber(new Date('2026-12-20T10:00:00Z'));
      expect(tn).toMatch(TRACKING_NUMBER_REGEX);
      expect(tn.startsWith('TRK-20261220-')).toBe(true);
    });

    it('is random (100 numbers are all different)', () => {
      const set = new Set(Array.from({ length: 100 }, () => ShipmentsService.generateTrackingNumber()));
      expect(set.size).toBe(100);
    });
  });

  describe('createForOrder (C11)', () => {
    it('creates a shipment with status CREATED, a first event and an ETA', async () => {
      model.findOne.mockReturnValue(query(null));
      model.create.mockImplementation(async (data) => ({ _id: new Types.ObjectId(), ...data }));

      const { shipment, created } = await service.createForOrder(dto);

      expect(created).toBe(true);
      expect(shipment.status).toBe(ShipmentStatus.CREATED);
      expect(shipment.trackingNumber).toMatch(TRACKING_NUMBER_REGEX);
      expect(shipment.events[0]).toMatchObject({ status: 'CREATED', note: 'Shipment created' });
      const days = (shipment.estimatedDelivery.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(1.9);
      expect(days).toBeLessThan(2.1);
    });

    it('is idempotent: a second call for the same order returns the existing shipment', async () => {
      const existing = shipmentDoc();
      model.findOne.mockReturnValue(query(existing));

      const result = await service.createForOrder(dto);

      expect(result).toEqual({ shipment: existing, created: false });
      expect(model.create).not.toHaveBeenCalled();
    });

    it('returns the winner when two identical requests race (duplicate orderId)', async () => {
      const winner = shipmentDoc();
      model.findOne.mockReturnValueOnce(query(null)).mockReturnValueOnce(query(winner));
      model.create.mockRejectedValue({ code: 11000, keyPattern: { orderId: 1 } });

      await expect(service.createForOrder(dto)).resolves.toEqual({ shipment: winner, created: false });
    });

    it('retries with a new tracking number when it already exists', async () => {
      model.findOne.mockReturnValue(query(null));
      model.create
        .mockRejectedValueOnce({ code: 11000, keyPattern: { trackingNumber: 1 } })
        .mockImplementation(async (data) => ({ _id: new Types.ObjectId(), ...data }));

      const { created } = await service.createForOrder(dto);
      expect(created).toBe(true);
      expect(model.create).toHaveBeenCalledTimes(2);
    });

    it('rejects an unknown methodCode with 400', async () => {
      methods.findByCode.mockResolvedValue(null);
      await expect(service.createForOrder({ ...dto, methodCode: 'TELEPORT' })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('track', () => {
    it('returns the public view WITHOUT address or userId', async () => {
      model.findOne.mockReturnValue(query(shipmentDoc()));
      const view = await service.track('TRK-20261220-7KQ2ZD');
      expect(view).toEqual(
        expect.objectContaining({ trackingNumber: 'TRK-20261220-7KQ2ZD', status: 'CREATED', methodCode: 'EXPRESS' }),
      );
      expect(view).not.toHaveProperty('address');
      expect(view).not.toHaveProperty('userId');
    });

    it('404 for an unknown tracking number', async () => {
      model.findOne.mockReturnValue(query(null));
      await expect(service.track('TRK-20000101-AAAAAA')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('lists', () => {
    it('mine() only queries the current user and paginates', async () => {
      model.find.mockReturnValue(query([shipmentDoc()]));
      model.countDocuments.mockReturnValue(query(1));
      const page = await service.mine(customer, { page: 2, limit: 5 });
      expect(model.find).toHaveBeenCalledWith({ userId: 'user-1' });
      expect(page).toMatchObject({ total: 1, page: 2, limit: 5 });
    });

    it('list() filters by status for admins', async () => {
      model.find.mockReturnValue(query([]));
      model.countDocuments.mockReturnValue(query(0));
      await service.list({ status: ShipmentStatus.PACKED, page: 1, limit: 20 });
      expect(model.find).toHaveBeenCalledWith({ status: 'PACKED' });
    });
  });

  describe('findOneFor', () => {
    const doc = shipmentDoc();

    it('the owner sees it', async () => {
      model.findById.mockReturnValue(query(doc));
      await expect(service.findOneFor(customer, String(doc._id))).resolves.toBe(doc);
    });

    it('an admin sees it', async () => {
      model.findById.mockReturnValue(query(doc));
      await expect(service.findOneFor(admin, String(doc._id))).resolves.toBe(doc);
    });

    it('another customer gets 403', async () => {
      model.findById.mockReturnValue(query(doc));
      await expect(service.findOneFor(otherCustomer, String(doc._id))).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('an invalid id is a 404 (not a 500)', async () => {
      await expect(service.findOneFor(admin, 'not-an-id')).rejects.toBeInstanceOf(NotFoundException);
      expect(model.findById).not.toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    const withStatus = (status: ShipmentStatus) => shipmentDoc({ status });

    function arrange(status: ShipmentStatus) {
      const doc = withStatus(status);
      model.findById.mockReturnValue(query(doc));
      model.findOneAndUpdate.mockImplementation((_filter, update) =>
        query({ ...doc, status: update.$set.status }),
      );
      return doc;
    }

    it('CREATED → PACKED saves, does not call Order, notifies the customer', async () => {
      const doc = arrange(ShipmentStatus.CREATED);
      const updated = await service.updateStatus(String(doc._id), ShipmentStatus.PACKED, ' Packed ');

      expect(updated.status).toBe('PACKED');
      expect(orderClient.updateStatus).not.toHaveBeenCalled();
      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: doc._id, status: 'CREATED' },
        expect.objectContaining({ $push: { events: expect.objectContaining({ status: 'PACKED', note: 'Packed' }) } }),
        { new: true },
      );
      expect(notifications.notify).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'SHIPMENT_UPDATED', userId: 'user-1', link: '/track/TRK-20261220-7KQ2ZD' }),
      );
    });

    it('PACKED → IN_TRANSIT calls Order C9 with SHIPPED before saving', async () => {
      const doc = arrange(ShipmentStatus.PACKED);
      await service.updateStatus(String(doc._id), ShipmentStatus.IN_TRANSIT);
      expect(orderClient.updateStatus).toHaveBeenCalledWith(doc.orderId, 'SHIPPED', String(doc._id));
      const orderCall = orderClient.updateStatus.mock.invocationCallOrder[0];
      const saveCall = model.findOneAndUpdate.mock.invocationCallOrder[0];
      expect(orderCall).toBeLessThan(saveCall);
    });

    it('OUT_FOR_DELIVERY → DELIVERED calls Order C9 with DELIVERED', async () => {
      const doc = arrange(ShipmentStatus.OUT_FOR_DELIVERY);
      await service.updateStatus(String(doc._id), ShipmentStatus.DELIVERED);
      expect(orderClient.updateStatus).toHaveBeenCalledWith(doc.orderId, 'DELIVERED', String(doc._id));
    });

    it.each([
      [ShipmentStatus.CREATED, ShipmentStatus.DELIVERED], // skipping steps
      [ShipmentStatus.IN_TRANSIT, ShipmentStatus.PACKED], // going back
      [ShipmentStatus.PACKED, ShipmentStatus.PACKED], // same status
      [ShipmentStatus.DELIVERED, ShipmentStatus.DELIVERED], // already finished
    ])('%s → %s is a 409 and nothing changes', async (from, to) => {
      const doc = arrange(from);
      await expect(service.updateStatus(String(doc._id), to)).rejects.toThrow(
        new ConflictException(`Invalid status transition ${from} → ${to}`),
      );
      expect(orderClient.updateStatus).not.toHaveBeenCalled();
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('Order down → 502 and the shipment is NOT changed', async () => {
      const doc = arrange(ShipmentStatus.PACKED);
      orderClient.updateStatus.mockRejectedValue(new BadGatewayException('Order service unavailable'));
      await expect(service.updateStatus(String(doc._id), ShipmentStatus.IN_TRANSIT)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a Notification failure does not fail the status change', async () => {
      const doc = arrange(ShipmentStatus.CREATED);
      notifications.notify.mockRejectedValue(new Error('notification-service down'));
      await expect(service.updateStatus(String(doc._id), ShipmentStatus.PACKED)).resolves.toMatchObject({ status: 'PACKED' });
    });

    it('409 when another admin changed it at the same time', async () => {
      const doc = withStatus(ShipmentStatus.CREATED);
      model.findById.mockReturnValue(query(doc));
      model.findOneAndUpdate.mockReturnValue(query(null));
      await expect(service.updateStatus(String(doc._id), ShipmentStatus.PACKED)).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
