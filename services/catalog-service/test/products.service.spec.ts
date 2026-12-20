import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProductsService } from '../src/products/products.service';

describe('ProductsService', () => {
  const productModel: any = { exists: jest.fn(), findById: jest.fn(), find: jest.fn(), updateOne: jest.fn(), create: jest.fn() };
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

  it('softDelete throws 404 when nothing matched', async () => {
    productModel.updateOne.mockResolvedValue({ matchedCount: 0 });
    await expect(service.softDelete('665e0a1b2c3d4e5f6a7b8c9d')).rejects.toBeInstanceOf(NotFoundException);
  });
});
