import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ReservationDocument = HydratedDocument<Reservation>;
export type ReservationStatus = 'RESERVED' | 'COMMITTED' | 'RELEASED';

@Schema({ _id: false })
export class ReservationItem {
  @Prop({ required: true })
  productId: string;

  @Prop({ required: true, min: 1 })
  quantity: number;
}
const ReservationItemSchema = SchemaFactory.createForClass(ReservationItem);

/** Stock held for one unpaid order (contract C5). Committed when paid (C6), released otherwise (C7). */
@Schema({ timestamps: true, collection: 'reservations' })
export class Reservation {
  @Prop({ required: true, unique: true })
  orderId: string;

  @Prop({ type: [ReservationItemSchema], required: true })
  items: ReservationItem[];

  @Prop({ required: true, enum: ['RESERVED', 'COMMITTED', 'RELEASED'], default: 'RESERVED' })
  status: ReservationStatus;
}

export const ReservationSchema = SchemaFactory.createForClass(Reservation);
