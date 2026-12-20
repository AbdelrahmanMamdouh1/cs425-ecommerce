import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { OrderStatus } from '../constants/order-status';

// Item snapshot: name and price are copied from the cart at checkout time,
// so later catalog price changes never change an existing order.
@Schema({ _id: false })
export class OrderItem {
  @Prop({ required: true }) productId: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ required: true, min: 1 }) quantity: number;
}
export const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

@Schema({ _id: false })
export class ShippingAddress {
  @Prop({ required: true }) fullName: string;
  @Prop({ required: true }) line1: string;
  @Prop({ required: true }) city: string;
  @Prop({ required: true }) country: string;
  @Prop({ required: true }) phone: string;
}
export const ShippingAddressSchema = SchemaFactory.createForClass(ShippingAddress);

@Schema({ _id: false })
export class StatusHistoryEntry {
  @Prop({ required: true, enum: Object.values(OrderStatus) }) status: OrderStatus;
  @Prop({ required: true, default: () => new Date() }) at: Date;
  @Prop() note?: string;
}
export const StatusHistoryEntrySchema = SchemaFactory.createForClass(StatusHistoryEntry);

@Schema({ timestamps: true, collection: 'orders' })
export class Order {
  @Prop({ required: true }) userId: string;
  @Prop({ type: [OrderItemSchema], required: true }) items: OrderItem[];
  @Prop({ required: true, min: 0 }) subtotal: number;
  @Prop({ required: true, min: 0 }) shippingFee: number;
  @Prop({ required: true, min: 0 }) total: number;
  @Prop({ required: true, enum: Object.values(OrderStatus), default: OrderStatus.PENDING_PAYMENT })
  status: OrderStatus;
  @Prop({ type: ShippingAddressSchema, required: true }) shippingAddress: ShippingAddress;
  @Prop({ required: true }) shippingMethod: string;
  @Prop() paymentId?: string;
  @Prop() shipmentId?: string;
  @Prop() trackingNumber?: string;
  @Prop({ type: [StatusHistoryEntrySchema], default: [] }) statusHistory: StatusHistoryEntry[];
  createdAt?: Date;
  updatedAt?: Date;
}

export type OrderDocument = HydratedDocument<Order>;
export const OrderSchema = SchemaFactory.createForClass(Order);
OrderSchema.index({ userId: 1, createdAt: -1 }); // "my orders, newest first"
OrderSchema.index({ status: 1 }); // admin filter + best-seller aggregation
