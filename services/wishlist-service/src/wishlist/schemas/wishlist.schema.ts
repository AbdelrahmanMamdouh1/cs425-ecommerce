import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Maximum number of products in one wishlist. */
export const WISHLIST_MAX_ITEMS = 50;

// One saved product. Only the id is stored: name, price and image always come fresh from Catalog (C2).
@Schema({ _id: false }) // sub-document: no own _id
export class WishlistItem {
  @Prop({ required: true })
  productId!: string;

  @Prop({ required: true, default: () => new Date() })
  addedAt!: Date;
}

export const WishlistItemSchema = SchemaFactory.createForClass(WishlistItem);

export type WishlistDocument = HydratedDocument<Wishlist>;

// One wishlist per user. Collection "wishlists" in this service's own database (wishlist_db).
@Schema({ timestamps: true })
export class Wishlist {
  /** Owner id from the JWT (sub). unique: true → at most one wishlist per user. */
  @Prop({ required: true, unique: true })
  userId!: string;

  @Prop({ type: [WishlistItemSchema], default: [] })
  items!: WishlistItem[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const WishlistSchema = SchemaFactory.createForClass(Wishlist);
