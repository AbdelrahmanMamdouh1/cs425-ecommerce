import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { JwtPayload } from '../src/common/auth/jwt-payload.interface';
import { NOTIFICATION_TYPE_SEED } from '../src/notifications/constants/notification-types';
import { NotificationsService } from '../src/notifications/notifications.service';
import { Notification } from '../src/notifications/schemas/notification.schema';
import { NotificationType } from '../src/notifications/schemas/notification-type.schema';

const customer: JwtPayload = { sub: 'user-a', email: 'a@x.com', name: 'A', role: 'customer' };
const admin: JwtPayload = { sub: 'admin-1', email: 'admin@x.com', name: 'Admin', role: 'admin' };

/** A fake Mongoose query: every chain method returns itself, lean() resolves to the result. */
function query<T>(result: T) {
  const q: any = {};
  for (const m of ['sort', 'skip', 'limit', 'select']) q[m] = jest.fn().mockReturnValue(q);
  q.lean = jest.fn().mockResolvedValue(result);
  return q;
}

describe('NotificationsService', () => {
  let service: NotificationsService;
  let notifications: Record<string, jest.Mock>;
  let types: Record<string, jest.Mock>;

  beforeEach(async () => {
    notifications = {
      create: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      countDocuments: jest.fn(),
      findOneAndUpdate: jest.fn(),
      updateMany: jest.fn(),
    };
    types = { updateOne: jest.fn().mockResolvedValue({}), find: jest.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: getModelToken(Notification.name), useValue: notifications },
        { provide: getModelToken(NotificationType.name), useValue: types },
      ],
    }).compile();
    service = moduleRef.get(NotificationsService);
  });

  it('create() returns only the new id', async () => {
    const _id = new Types.ObjectId();
    notifications.create.mockResolvedValue({ _id });
    const result = await service.create({
      audience: 'user', userId: 'user-a', type: 'ORDER_PAID', title: 'Payment received', message: 'Paid.',
    });
    expect(result).toEqual({ id: String(_id) });
  });

  it('create() drops userId for admin notifications', async () => {
    notifications.create.mockResolvedValue({ _id: new Types.ObjectId() });
    await service.create({ audience: 'admin', userId: 'x', type: 'LOW_STOCK', title: 'Low stock', message: 'Blue T-Shirt' });
    expect(notifications.create.mock.calls[0][0].userId).toBeUndefined();
  });

  it('a customer only sees their own user notifications', async () => {
    notifications.find.mockReturnValue(query([]));
    notifications.countDocuments.mockResolvedValue(0);
    await service.findForUser(customer, { page: 1, limit: 20, unreadOnly: false });
    expect(notifications.find).toHaveBeenCalledWith({ audience: 'user', userId: 'user-a' });
  });

  it('an admin also sees audience=admin notifications', async () => {
    notifications.find.mockReturnValue(query([]));
    notifications.countDocuments.mockResolvedValue(0);
    await service.findForUser(admin, { page: 1, limit: 20, unreadOnly: true });
    expect(notifications.find).toHaveBeenCalledWith({
      $or: [{ audience: 'user', userId: 'admin-1' }, { audience: 'admin' }],
      read: false,
    });
  });

  it('findForUser() paginates and maps _id to id', async () => {
    const _id = new Types.ObjectId();
    const q = query([{ _id, audience: 'user', userId: 'user-a', type: 'ORDER_PAID', title: 'T', message: 'M', read: false }]);
    notifications.find.mockReturnValue(q);
    notifications.countDocuments.mockResolvedValue(21);
    const result = await service.findForUser(customer, { page: 2, limit: 20, unreadOnly: false });
    expect(q.skip).toHaveBeenCalledWith(20);
    expect(result.total).toBe(21);
    expect(result.items[0].id).toBe(String(_id));
    expect((result.items[0] as any)._id).toBeUndefined();
  });

  it('unreadCount() returns count, latestId and serverTime', async () => {
    const _id = new Types.ObjectId();
    notifications.countDocuments.mockResolvedValue(3);
    notifications.findOne.mockReturnValue(query({ _id }));
    const result = await service.unreadCount(customer);
    expect(notifications.countDocuments).toHaveBeenCalledWith({ audience: 'user', userId: 'user-a', read: false });
    expect(result.count).toBe(3);
    expect(result.latestId).toBe(String(_id));
    expect(typeof result.serverTime).toBe('string');
  });

  it("markRead() on someone else's notification → 404", async () => {
    notifications.findOneAndUpdate.mockReturnValue(query(null));
    await expect(service.markRead(customer, new Types.ObjectId().toHexString())).rejects.toBeInstanceOf(NotFoundException);
    // the filter always contains the visibility rule, so other users' notifications never match
    expect(notifications.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ audience: 'user', userId: 'user-a' });
  });

  it('markAllRead() returns how many were updated', async () => {
    notifications.updateMany.mockResolvedValue({ modifiedCount: 4 });
    await expect(service.markAllRead(customer)).resolves.toEqual({ updated: 4 });
  });

  it('seeding is idempotent (upsert + $setOnInsert for every type)', async () => {
    await service.seedTypes();
    await service.seedTypes();
    expect(types.updateOne).toHaveBeenCalledTimes(NOTIFICATION_TYPE_SEED.length * 2);
    for (const [filter, update, options] of types.updateOne.mock.calls) {
      expect(update).toHaveProperty('$setOnInsert');
      expect(options).toEqual({ upsert: true });
      expect(filter).toHaveProperty('code');
    }
  });

  it('listTypes() returns code, description, audience', async () => {
    types.find.mockReturnValue(query([{ _id: 'x', code: 'ORDER_PAID', description: 'd', audience: 'user' }]));
    await expect(service.listTypes()).resolves.toEqual([{ code: 'ORDER_PAID', description: 'd', audience: 'user' }]);
  });
});
