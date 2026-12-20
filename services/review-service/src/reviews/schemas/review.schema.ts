import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ReviewDocument = HydratedDocument<Review>;

// One product review. Collection "reviews" in this service's own database (review_db).
@Schema({ timestamps: true }) // adds createdAt and updatedAt automatically
export class Review {
  /** Catalog product id (the product itself lives in Abdelrahman's catalog_db, never here). */
  @Prop({ required: true })
  productId!: string;

  /** Author id: always taken from the JWT (sub), never from the request body. */
  @Prop({ required: true })
  userId!: string;

  /** Author display name: from the JWT (name), stored so lists don't need to call auth-service. */
  @Prop({ required: true, trim: true })
  userName!: string;

  @Prop({ required: true, min: 1, max: 5, validate: { validator: Number.isInteger, message: 'rating must be an integer' } })
  rating!: number;

  @Prop({ required: true, trim: true, minlength: 3, maxlength: 80 })
  title!: string;

  @Prop({ required: true, trim: true, minlength: 10, maxlength: 1000 })
  comment!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);

// One review per user per product: the DATABASE guarantees it, even with two requests at the same time.
// A second insert fails with duplicate-key error 11000, which the service turns into 409.
ReviewSchema.index({ productId: 1, userId: 1 }, { unique: true });
// "Reviews of a product, newest first" (product page, summary, SSE).
ReviewSchema.index({ productId: 1, createdAt: -1 });
// "My reviews" (/account/reviews).
ReviewSchema.index({ userId: 1 });
