import { BadGatewayException, BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { CatalogClient } from '../src/wishlist/clients/catalog.client';
import { Wishlist } from '../src/wishlist/schemas/wishlist.schema';
import { WishlistService } from '../src/wishlist/wishlist.service';

const USER = '665f1c2a3b4c5d6e7f809123';
const P1 = '665e0a1b2c3d4e5f6a7b8c9d';
const P2 = '665e0a1b2c3d4e5f6a7b8c9e';
const OLD = new Date('2026-12-01T10:00:00Z');
const NEW = new Date('2026-12-20T12:00:00Z');

/** A fake Mongoose query: chainable lean() then exec(). */
function query<T>(value: T) {
  const q: any = {};
  q.lean = jest.fn().mockReturnValue(q);
  q.exec = jest.fn().mockResolvedValue(value);
  return q;
}

describe('WishlistService', () => {
  let service: WishlistService;
  let model: Record<string, jest.Mock>;
  let catalog: { getProduct: jest.Mock; getProductsBatch: jest.Mock };

  beforeEach(async () => {
    model = {
      findOne: jest.fn(),
      updateOne: jest.fn().mockReturnValue(query({ acknowledged: true })),
      findOneAndUpdate: jest.fn(),
      exists: jest.fn(),
    };
    catalog = {
      getProduct: jest.fn().mockResolvedValue({ id: P1, isActive: true }),
      getProductsBatch: jest.fn().mockResolvedValue([
        { id: P1, name: 'Blue T-Shirt', price: 249.99, image: 'img1', isActive: true },
        { id: P2, name: 'Headphones', price: 1299, image: 'img2', isActive: false },
      ]),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        WishlistService,
        { provide: getModelToken(Wishlist.name), useValue: model },
        { provide: CatalogClient, useValue: catalog },
      ],
    }).compile();
    service = moduleRef.get(WishlistService);
  });

  describe('getForUser', () => {
    it('no wishlist yet → empty list (not 404) and no Catalog call', async () => {
      model.findOne.mockReturnValue(query(null));
      await expect(service.getForUser(USER)).resolves.toEqual({ userId: USER, count: 0, catalogAvailable: true, items: [] });
      expect(catalog.getProductsBatch).not.toHaveBeenCalled();
    });

    it('enriches items with ONE batch call, newest first', async () => {
      model.findOne.mockReturnValue(query({ userId: USER, items: [{ productId: P1, addedAt: OLD }, { productId: P2, addedAt: NEW }] }));

      const view = await service.getForUser(USER);

      expect(catalog.getProductsBatch).toHaveBeenCalledTimes(1);
      expect(catalog.getProductsBatch).toHaveBeenCalledWith([P2, P1]);
      expect(view).toEqual({
        userId: USER,
        count: 2,
        catalogAvailable: true,
        items: [
          { productId: P2, addedAt: NEW, name: 'Headphones', price: 1299, image: 'img2', isActive: false },
          { productId: P1, addedAt: OLD, name: 'Blue T-Shirt', price: 249.99, image: 'img1', isActive: true },
        ],
      });
    });

    it('Catalog batch error (502) → still 200 with catalogAvailable:false and ids only (graceful degradation)', async () => {
      model.findOne.mockReturnValue(query({ userId: USER, items: [{ productId: P1, addedAt: OLD }] }));
      catalog.getProductsBatch.mockRejectedValue(new BadGatewayException('Catalog service unavailable'));

      await expect(service.getForUser(USER)).resolves.toEqual({
        userId: USER,
        count: 1,
        catalogAvailable: false,
        items: [{ productId: P1, addedAt: OLD }],
      });
    });

    it('a product Catalog no longer knows keeps only its id and date', async () => {
      model.findOne.mockReturnValue(query({ userId: USER, items: [{ productId: 'gone', addedAt: OLD }] }));
      const view = await service.getForUser(USER);
      expect(view.items).toEqual([{ productId: 'gone', addedAt: OLD }]);
      expect(view.catalogAvailable).toBe(true);
    });
  });

  describe('addItem', () => {
    it('checks the product (C1), creates the wishlist if needed and pushes with ONE conditional update', async () => {
      model.findOneAndUpdate.mockReturnValue(query({ userId: USER, items: [{ productId: P1, addedAt: NEW }] }));

      const view = await service.addItem(USER, P1);

      expect(catalog.getProduct).toHaveBeenCalledWith(P1);
      expect(model.updateOne).toHaveBeenCalledWith({ userId: USER }, { $setOnInsert: { userId: USER, items: [] } }, { upsert: true });
      const [filter, update] = model.findOneAndUpdate.mock.calls[0];
      expect(filter).toEqual({ userId: USER, 'items.productId': { $ne: P1 }, 'items.49': { $exists: false } });
      expect(update).toEqual({ $push: { items: { productId: P1, addedAt: expect.any(Date) } } });
      expect(view.count).toBe(1);
    });

    it('adding twice does not duplicate: still 1 item and no error (idempotent)', async () => {
      model.findOneAndUpdate.mockReturnValue(query(null)); // condition "not already there" failed
      model.findOne.mockReturnValue(query({ userId: USER, items: [{ productId: P1, addedAt: OLD }] }));

      const view = await service.addItem(USER, P1);

      expect(view.count).toBe(1);
      expect(view.items.map((i) => i.productId)).toEqual([P1]);
    });

    it('the 51st item → 400 "Wishlist is full (50 items)"', async () => {
      const fifty = Array.from({ length: 50 }, (_, i) => ({ productId: `p${i}`, addedAt: OLD }));
      model.findOneAndUpdate.mockReturnValue(query(null));
      model.findOne.mockReturnValue(query({ userId: USER, items: fifty }));

      await expect(service.addItem(USER, P2)).rejects.toThrow(new BadRequestException('Wishlist is full (50 items)'));
    });

    it('unknown product → 404 and the database is not touched', async () => {
      catalog.getProduct.mockRejectedValue(new NotFoundException('Product not found'));
      await expect(service.addItem(USER, P1)).rejects.toThrow(NotFoundException);
      expect(model.updateOne).not.toHaveBeenCalled();
    });

    it('Catalog down while adding → 502', async () => {
      catalog.getProduct.mockRejectedValue(new BadGatewayException('Catalog service unavailable'));
      await expect(service.addItem(USER, P1)).rejects.toThrow(BadGatewayException);
    });

    it('two first adds at once: the duplicate-key error of the losing upsert is ignored', async () => {
      model.updateOne.mockReturnValue({ exec: jest.fn().mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 })) });
      model.findOneAndUpdate.mockReturnValue(query({ userId: USER, items: [{ productId: P1, addedAt: NEW }] }));
      await expect(service.addItem(USER, P1)).resolves.toMatchObject({ count: 1 });
    });
  });

  describe('removeItem', () => {
    it('pulls the product atomically and returns the updated list', async () => {
      model.findOneAndUpdate.mockReturnValue(query({ userId: USER, items: [] }));
      await expect(service.removeItem(USER, P1)).resolves.toEqual({ userId: USER, count: 0, catalogAvailable: true, items: [] });
      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: USER, 'items.productId': P1 },
        { $pull: { items: { productId: P1 } } },
        { new: true },
      );
    });

    it('removing a missing item → 404 "Product not in wishlist"', async () => {
      model.findOneAndUpdate.mockReturnValue(query(null));
      await expect(service.removeItem(USER, P1)).rejects.toThrow(new NotFoundException('Product not in wishlist'));
    });
  });

  it('contains → {inWishlist}', async () => {
    model.exists.mockReturnValueOnce(query({ _id: 'x' })).mockReturnValueOnce(query(null));
    await expect(service.contains(USER, P1)).resolves.toEqual({ inWishlist: true });
    await expect(service.contains(USER, P2)).resolves.toEqual({ inWishlist: false });
    expect(model.exists).toHaveBeenCalledWith({ userId: USER, 'items.productId': P1 });
  });
});
