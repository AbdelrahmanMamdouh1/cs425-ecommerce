import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { SHIPMENT_STATUSES, ShipmentStatus } from '../constants/shipment-status';

// Delivery address, stored inside the shipment (no separate collection).
@Schema({ _id: false })
export class Address {
  @Prop({ required: true }) fullName: string;
  @Prop({ required: true }) line1: string;
  @Prop({ required: true }) city: string;
  @Prop({ required: true }) country: string;
  @Prop({ required: true }) phone: string;
}
export const AddressSchema = SchemaFactory.createForClass(Address);

// One entry of the status timeline.
@Schema({ _id: false })
export class ShipmentEvent {
  @Prop({ required: true, enum: SHIPMENT_STATUSES }) status: ShipmentStatus;
  @Prop({ default: '' }) note: string;
  @Prop({ required: true, default: () => new Date() }) at: Date;
}
export const ShipmentEventSchema = SchemaFactory.createForClass(ShipmentEvent);

@Schema({ timestamps: true, collection: 'shipments' })
export class Shipment {
  // unique: one shipment per order (this is what makes C11 idempotent).
  @Prop({ required: true, unique: true }) orderId: string;
  @Prop({ required: true }) userId: string;
  @Prop({ required: true, unique: true }) trackingNumber: string;
  @Prop({ required: true }) methodCode: string;
  @Prop({ type: AddressSchema, required: true }) address: Address;
  @Prop({ required: true, enum: SHIPMENT_STATUSES, default: ShipmentStatus.CREATED }) status: ShipmentStatus;
  @Prop({ type: [ShipmentEventSchema], default: [] }) events: ShipmentEvent[];
  @Prop({ required: true }) estimatedDelivery: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ShipmentDocument = HydratedDocument<Shipment>;
export const ShipmentSchema = SchemaFactory.createForClass(Shipment);
// "My shipments" lists are sorted newest first for one user.
ShipmentSchema.index({ userId: 1, createdAt: -1 });
