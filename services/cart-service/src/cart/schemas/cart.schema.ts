import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// One line of the cart. name/price/image are a SNAPSHOT copied from Catalog when the item is added:
// the cart never reads Catalog's database. _id: false = no extra id for each line.
@Schema({ _id: false })
export class CartItem {
  @Prop({ type: String, required: true })
  productId: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: Number, required: true, min: 0 })
  price: number;

  @Prop({ type: String })
  image?: string;

  @Prop({ type: Number, required: true, min: 1, max: 20, validate: Number.isInteger })
  quantity: number;
}
export const CartItemSchema = SchemaFactory.createForClass(CartItem);

// One cart per user (userId is unique).
@Schema({ timestamps: true, collection: 'carts' })
export class Cart {
  @Prop({ type: String, required: true, unique: true })
  userId: string;

  @Prop({ type: [CartItemSchema], default: [] })
  items: CartItem[];

  createdAt?: Date;
  updatedAt?: Date;
}

export type CartDocument = HydratedDocument<Cart>;
export const CartSchema = SchemaFactory.createForClass(Cart);
