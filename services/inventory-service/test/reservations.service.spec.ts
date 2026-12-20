import { ConflictException, NotFoundException } from '@nestjs/common';
import { ReservationsService } from '../src/reservations/reservations.service';

describe('ReservationsService', () => {
  const reservations: any = { findOne: jest.fn(), create: jest.fn(), findOneAndUpdate: jest.fn() };
  const stock: any = { updateOne: jest.fn() };
  const inventory: any = { afterChangeById: jest.fn() };
  const service = new ReservationsService(reservations, stock, inventory);
  const orderId = '6660aa11bb22cc33dd44ee55';

  beforeEach(() => jest.clearAllMocks());

  it('reserves all items and creates the reservation', async () => {
    reservations.findOne.mockResolvedValue(null);
    stock.updateOne.mockResolvedValue({ modifiedCount: 1 });
    reservations.create.mockImplementation(async (r: any) => r);
    const result = await service.reserve({ orderId, items: [{ productId: 'a', quantity: 2 }, { productId: 'a', quantity: 1 }] });
    expect(result).toEqual({ orderId, status: 'RESERVED', items: [{ productId: 'a', quantity: 3 }] }); // lines merged
  });

  it('is all-or-nothing: gives back earlier items and returns 409 with the productId', async () => {
    reservations.findOne.mockResolvedValue(null);
    stock.updateOne
      .mockResolvedValueOnce({ modifiedCount: 1 }) // item a reserved
      .mockResolvedValueOnce({ modifiedCount: 0 }) // item b: not enough stock
      .mockResolvedValue({ modifiedCount: 1 }); // rollback of a
    const err = await service
      .reserve({ orderId, items: [{ productId: 'a', quantity: 1 }, { productId: 'b', quantity: 5 }] })
      .catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse()).toMatchObject({ productId: 'b' });
    expect(stock.updateOne).toHaveBeenLastCalledWith({ productId: 'a' }, { $inc: { reserved: -1, version: 1 } });
    expect(reservations.create).not.toHaveBeenCalled();
  });

  it('is idempotent per order', async () => {
    reservations.findOne.mockResolvedValue({ orderId, status: 'RESERVED', items: [{ productId: 'a', quantity: 1 }] });
    await service.reserve({ orderId, items: [{ productId: 'a', quantity: 1 }] });
    expect(stock.updateOne).not.toHaveBeenCalled();
  });

  it('commit after release → 409; unknown order → 404; second commit → no stock change', async () => {
    reservations.findOneAndUpdate.mockResolvedValue(null);
    reservations.findOne.mockResolvedValueOnce({ orderId, status: 'RELEASED', items: [] });
    await expect(service.commit(orderId)).rejects.toBeInstanceOf(ConflictException);
    reservations.findOne.mockResolvedValueOnce(null);
    await expect(service.commit(orderId)).rejects.toBeInstanceOf(NotFoundException);
    reservations.findOne.mockResolvedValueOnce({ orderId, status: 'COMMITTED', items: [] });
    await expect(service.commit(orderId)).resolves.toMatchObject({ status: 'COMMITTED' });
    expect(stock.updateOne).not.toHaveBeenCalled();
  });
});
