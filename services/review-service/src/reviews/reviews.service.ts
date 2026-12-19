import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { CatalogClient } from './clients/catalog.client';
import { REVIEW_GUIDELINES, ReviewGuidelines } from './constants/review-guidelines';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewQueryDto } from './dto/review-query.dto';
import { isObjectId } from './pipes/parse-object-id.pipe';
import { ReviewEventsService } from './review-events.service';
import { Review, ReviewDocument } from './schemas/review.schema';

export type RatingDistribution = Record<'1' | '2' | '3' | '4' | '5', number>;

/** Response of GET /reviews/product/:productId/summary (also sent inside SSE events). */
export interface ReviewSummary {
  productId: string;
  average: number; // rounded to 1 decimal, 0 when there are no reviews
  count: number;
  distribution: RatingDistribution;
}

/** One line of GET /reviews/top-rated. */
export interface TopRatedProduct {
  productId: string;
  name: string;
  image?: string;
  average: number;
  count: number;
}

/** Review as JSON (the base id-plugin turns _id into id). */
export type ReviewJson = Review & { id: string };

export interface PaginatedReviews {
  items: ReviewJson[];
  total: number;
  page: number;
  limit: number;
}

/** Round to 1 decimal (4.25 → 4.3). EPSILON fixes binary rounding errors such as 4.35 → 4.3. */
export function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private readonly reviewModel: Model<ReviewDocument>,
    private readonly catalog: CatalogClient,
    private readonly reviewEvents: ReviewEventsService,
  ) {}

  /** POST /reviews — the author comes from the JWT; the product must exist in Catalog (C1). */
  async create(user: JwtPayload, dto: CreateReviewDto): Promise<ReviewJson> {
    await this.catalog.getProduct(dto.productId); // 404 "Product not found" / 502 if Catalog is down

    let saved: ReviewDocument;
    try {
      saved = await this.reviewModel.create({
        productId: dto.productId,
        userId: user.sub,
        userName: user.name,
        rating: dto.rating,
        title: dto.title,
        comment: dto.comment,
      });
    } catch (err) {
      // The unique index {productId, userId} rejected a second review by the same user.
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException('You already reviewed this product');
      }
      throw err;
    }

    const review = saved.toJSON() as unknown as ReviewJson;

    // REAL-TIME: tell every open product page about the new review and the new average.
    const summary = await this.summary(dto.productId);
    this.reviewEvents.emit({
      productId: dto.productId,
      type: 'review.created',
      data: {
        review: {
          id: review.id,
          productId: review.productId,
          userName: review.userName,
          rating: review.rating,
          title: review.title,
          comment: review.comment,
          createdAt: review.createdAt,
        },
        summary,
      },
    });

    return review;
  }

  /** GET /reviews/product/:productId — newest first, optional star filter, paginated. */
  async listByProduct(productId: string, query: ReviewQueryDto, rating?: number): Promise<PaginatedReviews> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const filter: Record<string, unknown> = { productId };
    if (rating !== undefined) filter.rating = rating;

    const [items, total] = await Promise.all([
      this.reviewModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.reviewModel.countDocuments(filter).exec(),
    ]);

    return { items: items.map((r) => r.toJSON() as unknown as ReviewJson), total, page, limit };
  }

  /**
   * GET /reviews/product/:productId/summary — computed with ONE aggregation every time, never stored,
   * so it can never be out of date. $facet runs two groupings on the same matched reviews.
   */
  async summary(productId: string): Promise<ReviewSummary> {
    const [result] = await this.reviewModel
      .aggregate<{
        overall: { average: number; count: number }[];
        perRating: { _id: number; count: number }[];
      }>([
        { $match: { productId } },
        {
          $facet: {
            overall: [{ $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }],
            perRating: [{ $group: { _id: '$rating', count: { $sum: 1 } } }],
          },
        },
      ])
      .exec();

    const distribution: RatingDistribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    for (const bucket of result?.perRating ?? []) {
      const key = String(bucket._id) as keyof RatingDistribution;
      if (key in distribution) distribution[key] = bucket.count;
    }

    const overall = result?.overall?.[0];
    return {
      productId,
      average: overall ? round1(overall.average) : 0,
      count: overall?.count ?? 0,
      distribution,
    };
  }

  /** Used by ReviewOwnerGuard: the review or 404 (400 for an invalid id, since guards run before pipes). */
  async findById(id: string): Promise<ReviewDocument> {
    if (!isObjectId(id)) throw new BadRequestException('Invalid id');
    const review = await this.reviewModel.findById(id).exec();
    if (!review) throw new NotFoundException('Review not found');
    return review;
  }

  /** DELETE /reviews/:id — ReviewOwnerGuard has already checked author-or-admin. */
  async remove(id: string): Promise<void> {
    const deleted = await this.reviewModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException('Review not found');

    // REAL-TIME: viewers remove it from their list and get the new average.
    const summary = await this.summary(deleted.productId);
    this.reviewEvents.emit({
      productId: deleted.productId,
      type: 'review.deleted',
      data: { reviewId: String(deleted._id), summary },
    });
  }

  /** GET /reviews/mine — every review the logged-in user wrote, newest first. */
  async mine(userId: string): Promise<ReviewJson[]> {
    const reviews = await this.reviewModel.find({ userId }).sort({ createdAt: -1 }).exec();
    return reviews.map((r) => r.toJSON() as unknown as ReviewJson);
  }

  /**
   * GET /reviews/top-rated — average and count per product (aggregation), only products with at least
   * minReviews reviews, best average first (more reviews wins a tie). Names come from ONE Catalog
   * batch call (C2); products Catalog no longer knows are skipped.
   */
  async topRated(limit: number, minReviews: number): Promise<TopRatedProduct[]> {
    const ranked = await this.reviewModel
      .aggregate<{ _id: string; average: number; count: number }>([
        { $group: { _id: '$productId', average: { $avg: '$rating' }, count: { $sum: 1 } } },
        { $match: { count: { $gte: minReviews } } },
        { $sort: { average: -1, count: -1, _id: 1 } },
        { $limit: limit },
      ])
      .exec();

    if (ranked.length === 0) return [];

    const products = await this.catalog.getProductsBatch(ranked.map((r) => r._id));
    const byId = new Map(products.map((p) => [p.id, p]));

    return ranked
      .filter((r) => byId.has(r._id))
      .map((r) => {
        const product = byId.get(r._id)!;
        return {
          productId: r._id,
          name: product.name,
          image: product.image,
          average: round1(r.average),
          count: r.count,
        };
      });
  }

  /** GET /reviews/guidelines — a constant (used by the SSG page). */
  guidelines(): ReviewGuidelines {
    return REVIEW_GUIDELINES;
  }
}
