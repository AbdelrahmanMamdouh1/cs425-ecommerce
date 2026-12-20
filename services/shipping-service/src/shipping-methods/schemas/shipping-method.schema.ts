import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true, collection: 'shipping_methods' })
export class ShippingMethod {
  @Prop({ required: true, unique: true }) code: string; // STANDARD | EXPRESS | PICKUP
  @Prop({ required: true }) name: string;
  @Prop({ required: true, min: 0 }) price: number; // EGP
  @Prop({ required: true, min: 0 }) etaDays: number; // estimated delivery time in days
}

export type ShippingMethodDocument = HydratedDocument<ShippingMethod>;
export const ShippingMethodSchema = SchemaFactory.createForClass(ShippingMethod);
