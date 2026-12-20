import { BadGatewayException, BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { CartService, round2 } from '../src/cart/cart.service';
import { CatalogClient, CatalogProduct } from '../src/cart/clients/catalog.client';
import { Cart } from '../src/cart/schemas/cart.schema';

const PRODUCT_ID = '665e0a1b2c3d4e5f6a7b8c9d';
const product: CatalogProduct = {
  id: PRODUCT_ID, name: 'Blue T-Shirt', slug: 'blue-t-shirt', price: 249.99,
  images: ['https://img/tshirt.jpg'], categoryId: 'c1', isActive: true,
};

/** A fake Mongoose query whose lean() resolves to the given value. */
const lean = <T>(value: T) => ({ lean: jest.fn().mockResolvedValue(value) });

describe('CartService', () => {
  let service: CartService;
  let carts: Record<string, jest.Mock>;
  let catalog: { getProduct: jest.Mock };

  beforeEach(async () => {
    carts = {
      findOne: jest.fn(),
      updateOne: jest.fn().mockResolvedValue({}),
      findOneAndUpdate: jest.fn(),
      aggregate: jest.fn(),
    };
    catalog = { getProduct: jest.fn().mockResolvedValue(product) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        CartService,
        { provide: getModelToken(Cart.name), useValue: carts },
        { provide: CatalogClient, useValue: catalog },
      ],
    }).compile();
    service = moduleRef.get(CartService);
  });

  it('getCart() returns an empty cart (not 404) when the user has none', async () => {
    carts.findOne.mockReturnValue(lean(null));
    await expect(service.getCart('u1')).resolves.toEqual({ userId: 'u1', items: [], subtotal: 0, itemCount: 0 });
  });

  it('getCart() computes subtotal and itemCount for 2 products', async () => {
    carts.findOne.mockReturnValue(lean({
      userId: 'u1',
      items: [
        { productId: 'a', name: 'A', price: 249.99, quantity: 2 },
        { productId: 'b', name: 'B', price: 1299, quantity: 1 },
      ],
    }));
    const cart = await service.getCart('u1');
    expect(cart.subtotal).toBe(1798.98);
    expect(cart.itemCount).toBe(3);
  });

  it('rounds the subtotal to 2 decimals', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
    expect(round2(3 * 19.99)).toBe(59.97);
  });

  it('addItem() pushes a new line with a snapshot from Catalog', async () => {
    carts.findOneAndUpdate
      .mockReturnValueOnce(lean(null)) // not in the cart yet
      .mockReturnValueOnce(lean({ userId: 'u1', items: [{ productId: PRODUCT_ID, name: 'Blue T-Shirt', price: 249.99, image: 'https://img/tshirt.jpg', quantity: 2 }] }));
    const cart = await service.addItem('u1', { productId: PRODUCT_ID, quantity: 2 });
    const pushUpdate = carts.findOneAndUpdate.mock.calls[1][1];
    expect(pushUpdate.$push.items).toEqual({ productId: PRODUCT_ID, name: 'Blue T-Shirt', price: 249.99, image: 'https://img/tshirt.jpg', quantity: 2 });
    expect(carts.updateOne).toHaveBeenCalledWith({ userId: 'u1' }, { $setOnInsert: { userId: 'u1', items: [] } }, { upsert: true });
    expect(cart.subtotal).toBe(499.98);
  });

  it('adding the same product twice increases its quantity', async () => {
    carts.findOneAndUpdate.mockReturnValueOnce(lean({ userId: 'u1', items: [{ productId: PRODUCT_ID, name: 'Blue T-Shirt', price: 249.99, quantity: 5 }] }));
    const cart = await service.addItem('u1', { productId: PRODUCT_ID, quantity: 3 });
    const [filter, update] = carts.findOneAndUpdate.mock.calls[0];
    expect(update.$inc).toEqual({ 'items.$.quantity': 3 });
    // only matches while the result stays ≤ 20
    expect(filter.items.$elemMatch.quantity).toEqual({ $lte: 17 });
    expect(cart.itemCount).toBe(5);
    expect(carts.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('going above 20 after the increase → 400', async () => {
    carts.findOneAndUpdate.mockReturnValue(lean(null)); // neither "increase" nor "push" matched
    await expect(service.addItem('u1', { productId: PRODUCT_ID, quantity: 5 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('unknown product → 404 (from Catalog)', async () => {
    catalog.getProduct.mockRejectedValue(new NotFoundException('Product not found'));
    await expect(service.addItem('u1', { productId: PRODUCT_ID, quantity: 1 })).rejects.toBeInstanceOf(NotFoundException);
    expect(carts.updateOne).not.toHaveBeenCalled();
  });

  it('inactive product → 400 "Product is not available"', async () => {
    catalog.getProduct.mockResolvedValue({ ...product, isActive: false });
    await expect(service.addItem('u1', { productId: PRODUCT_ID, quantity: 1 })).rejects.toThrow('Product is not available');
  });

  it('Catalog down → 502', async () => {
    catalog.getProduct.mockRejectedValue(new BadGatewayException('Catalog service unavailable'));
    await expect(service.addItem('u1', { productId: PRODUCT_ID, quantity: 1 })).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('updateQuantity() sets the quantity; missing item → 404', async () => {
    carts.findOneAndUpdate.mockReturnValueOnce(lean({ userId: 'u1', items: [{ productId: PRODUCT_ID, name: 'X', price: 10, quantity: 7 }] }));
    await expect(service.updateQuantity('u1', PRODUCT_ID, 7)).resolves.toMatchObject({ itemCount: 7, subtotal: 70 });
    carts.findOneAndUpdate.mockReturnValueOnce(lean(null));
    await expect(service.updateQuantity('u1', 'nope', 2)).rejects.toThrow('Item not in cart');
  });

  it('removeItem() pulls the line; missing item → 404', async () => {
    carts.findOneAndUpdate.mockReturnValueOnce(lean({ userId: 'u1', items: [] }));
    await expect(service.removeItem('u1', PRODUCT_ID)).resolves.toMatchObject({ items: [], subtotal: 0 });
    expect(carts.findOneAndUpdate.mock.calls[0][1]).toEqual({ $pull: { items: { productId: PRODUCT_ID } } });
    carts.findOneAndUpdate.mockReturnValueOnce(lean(null));
    await expect(service.removeItem('u1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('clear() empties the cart', async () => {
    await service.clear('u1');
    expect(carts.updateOne).toHaveBeenCalledWith({ userId: 'u1' }, { $set: { items: [] } });
  });

  it('getForOrder() returns the contract C3 shape', async () => {
    carts.findOne.mockReturnValue(lean({ userId: 'u1', updatedAt: new Date(), items: [{ productId: 'a', name: 'A', price: 249.99, image: 'i', quantity: 2 }] }));
    await expect(service.getForOrder('u1')).resolves.toEqual({
      userId: 'u1', items: [{ productId: 'a', name: 'A', price: 249.99, quantity: 2 }], subtotal: 499.98,
    });
  });

  it('popular() maps the aggregation result', async () => {
    carts.aggregate.mockResolvedValue([{ _id: 'a', name: 'A', timesInCarts: 7, totalQuantity: 12 }]);
    await expect(service.popular(5)).resolves.toEqual([{ productId: 'a', name: 'A', timesInCarts: 7, totalQuantity: 12 }]);
    const pipeline = carts.aggregate.mock.calls[0][0];
    expect(pipeline[0]).toEqual({ $unwind: '$items' });
    expect(pipeline[pipeline.length - 1]).toEqual({ $limit: 5 });
  });
});
