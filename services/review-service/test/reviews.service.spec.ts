import { BadGatewayException, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { CatalogClient } from '../src/reviews/clients/catalog.client';
import { REVIEW_GUIDELINES } from '../src/reviews/constants/review-guidelines';
import { ReviewEventsService } from '../src/reviews/review-events.service';
import { ReviewsService, round1 } from '../src/reviews/reviews.service';
import { Review } from '../src/reviews/schemas/review.schema';
import { JwtPayload } from '../src/common/auth/jwt-payload.interface';

const PRODUCT = '665e0a1b2c3d4e5f6a7b8c9d';
const REVIEW_ID = '6662c3d4e5f6a7b8c9d0e1f2';
const user: JwtPayload = { sub: 'user-1', name: 'Test User', email: 't@example.com', role: 'customer' };
const dto = { productId: PRODUCT, rating: 5, title: 'Great quality', comment: 'Fabric is soft and the size is right.' };

/** A fake Mongoose query: chainable methods that finally resolve to `value` with exec(). */
function query<T>(value: T) {
  const q: any = {};
  for (const m of ['sort', 'skip', 'limit', 'lean']) q[m] = jest.fn().mockReturnValue(q);
  q.exec = jest.fn().mockResolvedValue(value);
  return q;
}

/** A fake saved document (toJSON like the base id-plugin). */
function doc(fields: Record<string, unknown>) {
  return { ...fields, toJSON: () => ({ id: REVIEW_ID, ...fields }) };
}

/** Aggregation result shape used by summary(). */
function facet(average: number | null, count: number, perRating: [number, number][]) {
  return [
    {
      overall: average === null ? [] : [{ average, count }],
      perRating: perRating.map(([rating, n]) => ({ _id: rating, count: n })),
    },
  ];
}

describe('ReviewsService', () => {
  let service: ReviewsService;
  let model: Record<string, jest.Mock>;
  let catalog: { getProduct: jest.Mock; getProductsBatch: jest.Mock };
  let events: { emit: jest.Mock };

  beforeEach(async () => {
    model = {
      create: jest.fn(),
      find: jest.fn(),
      countDocuments: jest.fn(),
      aggregate: jest.fn(),
      findById: jest.fn(),
      findByIdAndDelete: jest.fn(),
    };
    catalog = { getProduct: jest.fn().mockResolvedValue({ id: PRODUCT, isActive: true }), getProductsBatch: jest.fn() };
    events = { emit: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: getModelToken(Review.name), useValue: model },
        { provide: CatalogClient, useValue: catalog },
        { provide: ReviewEventsService, useValue: events },
      ],
    }).compile();
    service = moduleRef.get(ReviewsService);
  });

  describe('create', () => {
    it('saves the review with userId/userName from the JWT and emits review.created with the new summary', async () => {
      model.create.mockResolvedValue(doc({ ...dto, userId: user.sub, userName: user.name, createdAt: 'now' }));
      model.aggregate.mockReturnValue(query(facet(5, 1, [[5, 1]])));

      const review = await service.create(user, dto);

      expect(catalog.getProduct).toHaveBeenCalledWith(PRODUCT);
      expect(model.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1', userName: 'Test User' }));
      expect(review).toMatchObject({ id: REVIEW_ID, rating: 5, userId: 'user-1' });
      expect(events.emit).toHaveBeenCalledWith({
        productId: PRODUCT,
        type: 'review.created',
        data: {
          review: expect.objectContaining({ id: REVIEW_ID, userName: 'Test User', rating: 5 }),
          summary: { productId: PRODUCT, average: 5, count: 1, distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 1 } },
        },
      });
    });

    it('second review by the same user on the same product → 409', async () => {
      model.create.mockRejectedValue(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
      await expect(service.create(user, dto)).rejects.toThrow(new ConflictException('You already reviewed this product'));
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('unknown product → 404 and nothing is saved', async () => {
      catalog.getProduct.mockRejectedValue(new NotFoundException('Product not found'));
      await expect(service.create(user, dto)).rejects.toThrow(NotFoundException);
      expect(model.create).not.toHaveBeenCalled();
    });

    it('Catalog down → 502', async () => {
      catalog.getProduct.mockRejectedValue(new BadGatewayException('Catalog service unavailable'));
      await expect(service.create(user, dto)).rejects.toThrow(BadGatewayException);
    });
  });

  describe('listByProduct', () => {
    it('returns {items,total,page,limit}, newest first, with the optional star filter', async () => {
      const find = query([doc({ rating: 5 })]);
      model.find.mockReturnValue(find);
      model.countDocuments.mockReturnValue(query(11));

      const result = await service.listByProduct(PRODUCT, { page: 2, limit: 5 }, 5);

      expect(model.find).toHaveBeenCalledWith({ productId: PRODUCT, rating: 5 });
      expect(find.sort).toHaveBeenCalledWith({ createdAt: -1 });
      expect(find.skip).toHaveBeenCalledWith(5);
      expect(find.limit).toHaveBeenCalledWith(5);
      expect(result).toEqual({ items: [{ id: REVIEW_ID, rating: 5 }], total: 11, page: 2, limit: 5 });
    });

    it('without a rating there is no rating filter', async () => {
      model.find.mockReturnValue(query([]));
      model.countDocuments.mockReturnValue(query(0));
      await service.listByProduct(PRODUCT, { page: 1, limit: 10 });
      expect(model.find).toHaveBeenCalledWith({ productId: PRODUCT });
    });
  });

  describe('summary', () => {
    it('0 reviews → average 0, count 0, all-zero distribution', async () => {
      model.aggregate.mockReturnValue(query(facet(null, 0, [])));
      await expect(service.summary(PRODUCT)).resolves.toEqual({
        productId: PRODUCT,
        average: 0,
        count: 0,
        distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      });
    });

    it('many reviews → average rounded to 1 decimal and the distribution sums to count', async () => {
      // 12 reviews: 2,3,4,4,4,5×7 → average 4.333… → 4.3
      model.aggregate.mockReturnValue(query(facet(52 / 12, 12, [[2, 1], [3, 1], [4, 3], [5, 7]])));
      const summary = await service.summary(PRODUCT);
      expect(summary.average).toBe(4.3);
      expect(summary.count).toBe(12);
      expect(summary.distribution).toEqual({ '1': 0, '2': 1, '3': 1, '4': 3, '5': 7 });
      expect(Object.values(summary.distribution).reduce((a, b) => a + b, 0)).toBe(summary.count);
    });

    it('round1 rounds halves up (4.25 → 4.3, 4.35 → 4.4)', () => {
      expect(round1(4.25)).toBe(4.3);
      expect(round1(4.35)).toBe(4.4);
      expect(round1(3)).toBe(3);
    });
  });

  describe('findById / remove', () => {
    it('findById: invalid id → 400, missing → 404', async () => {
      await expect(service.findById('abc')).rejects.toThrow(BadRequestException);
      model.findById.mockReturnValue(query(null));
      await expect(service.findById(REVIEW_ID)).rejects.toThrow(NotFoundException);
    });

    it('remove deletes and emits review.deleted with the new summary', async () => {
      model.findByIdAndDelete.mockReturnValue(query({ _id: REVIEW_ID, productId: PRODUCT }));
      model.aggregate.mockReturnValue(query(facet(null, 0, [])));

      await service.remove(REVIEW_ID);

      expect(events.emit).toHaveBeenCalledWith({
        productId: PRODUCT,
        type: 'review.deleted',
        data: { reviewId: REVIEW_ID, summary: expect.objectContaining({ count: 0, average: 0 }) },
      });
    });

    it('remove of a missing review → 404', async () => {
      model.findByIdAndDelete.mockReturnValue(query(null));
      await expect(service.remove(REVIEW_ID)).rejects.toThrow(NotFoundException);
    });
  });

  it('mine returns my reviews, newest first', async () => {
    const find = query([doc({ userId: 'user-1' })]);
    model.find.mockReturnValue(find);
    await expect(service.mine('user-1')).resolves.toEqual([{ id: REVIEW_ID, userId: 'user-1' }]);
    expect(model.find).toHaveBeenCalledWith({ userId: 'user-1' });
    expect(find.sort).toHaveBeenCalledWith({ createdAt: -1 });
  });

  describe('topRated', () => {
    it('adds names with ONE batch call and skips products Catalog does not return', async () => {
      model.aggregate.mockReturnValue(
        query([
          { _id: 'p1', average: 4.8333, count: 6 },
          { _id: 'gone', average: 4.5, count: 2 },
          { _id: 'p2', average: 4, count: 9 },
        ]),
      );
      catalog.getProductsBatch.mockResolvedValue([
        { id: 'p2', name: 'Headphones', price: 1, isActive: true },
        { id: 'p1', name: 'Blue T-Shirt', price: 2, image: 'img', isActive: true },
      ]);

      await expect(service.topRated(10, 2)).resolves.toEqual([
        { productId: 'p1', name: 'Blue T-Shirt', image: 'img', average: 4.8, count: 6 },
        { productId: 'p2', name: 'Headphones', image: undefined, average: 4, count: 9 },
      ]);
      expect(catalog.getProductsBatch).toHaveBeenCalledTimes(1);
      expect(catalog.getProductsBatch).toHaveBeenCalledWith(['p1', 'gone', 'p2']);
      const pipeline = model.aggregate.mock.calls[0][0];
      expect(pipeline).toContainEqual({ $match: { count: { $gte: 2 } } });
      expect(pipeline).toContainEqual({ $limit: 10 });
    });

    it('no reviews → [] without calling Catalog', async () => {
      model.aggregate.mockReturnValue(query([]));
      await expect(service.topRated(10, 1)).resolves.toEqual([]);
      expect(catalog.getProductsBatch).not.toHaveBeenCalled();
    });
  });

  it('guidelines returns the constant (5 rules, 5 star labels)', () => {
    const g = service.guidelines();
    expect(g).toBe(REVIEW_GUIDELINES);
    expect(g.rules).toHaveLength(5);
    expect(Object.keys(g.stars)).toEqual(['1', '2', '3', '4', '5']);
  });
});
