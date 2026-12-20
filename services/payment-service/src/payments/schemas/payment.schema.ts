import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
}

// A payment intent for one order. The amount is ALWAYS copied from the order (C8), never from the client.
@Schema({ timestamps: true, collection: 'payments' })
export class Payment {
  @Prop({ required: true }) orderId: string;
  @Prop({ required: true }) userId: string;
  @Prop({ required: true, min: 0 }) amount: number;
  @Prop({ required: true, default: 'EGP' }) currency: string;
  @Prop({ required: true, default: 'MOCK_CARD' }) method: string;
  @Prop({ required: true, enum: Object.values(PaymentStatus), default: PaymentStatus.PENDING })
  status: PaymentStatus;
  @Prop() failureReason?: string;
  @Prop() confirmedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type PaymentDocument = HydratedDocument<Payment>;
export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ orderId: 1 });
