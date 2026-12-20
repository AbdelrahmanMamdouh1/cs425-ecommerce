import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProductsService } from '../src/products/products.service';

describe('ProductsService', () => {
  const productModel: any = {
    exists: jest.fn(), findById: jest.fn(), find: jest.fn(), updateOne: jest.fn(), create: jest.fn(), countDocuments: jest.fn(), findOne: jest.fn(),
  };
  const categories: any = { findById: jest.fn() };
  const service = new ProductsService(productModel, categories);

  beforeEach(() => jest.clearAllMocks());

  it('uniqueSlug adds -2, -3 when the slug is taken', async () => {
    productModel.exists.mockResolvedValueOnce({ _id: 'a' }).mockResolvedValueOnce({ _id: 'b' }).mockResolvedValueOnce(null);
    await expect(service.uniqueSlug('Blue T-Shirt')).resolves.toBe('blue-t-shirt-3');
  });

  it('findById throws 404 for an unknown product', async () => {
    productModel.findById.mockResolvedValue(null);
    await expect(service.findById('665e0a1b2c3d4e5f6a7b8c9d')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('create rejects an unknown category with 400', async () => {
    categories.findById.mockResolvedValue(null);
    await expect(
      service.create({ name: 'X Product', price: 10, categoryId: '665e0a1b2c3d4e5f6a7b8c9d' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('batch maps products and skips unknown ids', async () => {
    productModel.find.mockResolvedValue([
      { _id: { toString: () => 'p1' }, name: 'Mug', price: 129, images: ['https://img'], isActive: true },
    ]);
    await expect(service.batch(['p1', 'p1', 'unknown'])).resolves.toEqual([
      { id: 'p1', name: 'Mug', price: 129, image: 'https://img', isActive: true },
    ]);
    expect(productModel.find).toHaveBeenCalledWith({ _id: { $in: ['p1', 'unknown'] } });
  });

  describe('upsertForSeed', () => {
    const data = { name: 'Tennis Racket', description: 'd', price: 10, categoryId: 'c' as any, images: ['https://img'] };

    it('renames the product found under its former name (same document, new slug)', async () => {
      const existing = { set: jest.fn(), save: jest.fn().mockResolvedValue('saved') };
      productModel.findOne.mockResolvedValue(existing);
      await expect(service.upsertForSeed({ ...data, formerly: 'Yoga Mat' })).resolves.toBe('saved');
      expect(productModel.findOne).toHaveBeenCalledWith({ slug: { $in: ['tennis-racket', 'yoga-mat'] } });
      expect(existing.set).toHaveBeenCalledWith({ ...data, slug: 'tennis-racket' });
      expect(productModel.create).not.toHaveBeenCalled();
    });

    it('creates the product when it does not exist yet', async () => {
      productModel.findOne.mockResolvedValue(null);
      await service.upsertForSeed(data);
      expect(productModel.create).toHaveBeenCalledWith({ ...data, slug: 'tennis-racket', isActive: true });
    });
  });

  describe('findAll status filter', () => {
    const query = { sort: 'newest', page: 1, limit: 12 } as any;
    const chain = { sort: () => chain, skip: () => chain, limit: () => Promise.resolve([]) };
    beforeEach(() => {
      productModel.find.mockReturnValue(chain);
      productModel.countDocuments.mockResolvedValue(0);
    });

    it('public search returns only active products', async () => {
      await service.findAll(query);
      expect(productModel.find).toHaveBeenCalledWith({ isActive: true }, {});
    });

    it('admin "all" does not filter on isActive', async () => {
      await service.findAll(query, 'all');
      expect(productModel.find).toHaveBeenCalledWith({}, {});
    });

    it('admin "inactive" lists soft-deleted products only', async () => {
      await service.findAll(query, 'inactive');
      expect(productModel.find).toHaveBeenCalledWith({ isActive: false }, {});
    });
  });

  it('softDelete throws 404 when nothing matched', async () => {
    productModel.updateOne.mockResolvedValue({ matchedCount: 0 });
    await expect(service.softDelete('665e0a1b2c3d4e5f6a7b8c9d')).rejects.toBeInstanceOf(NotFoundException);
  });
});
