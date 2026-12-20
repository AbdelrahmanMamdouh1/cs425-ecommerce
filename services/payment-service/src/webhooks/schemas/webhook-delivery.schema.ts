import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export enum DeliveryStatus {
  PENDING = 'PENDING',
  DELIVERED = 'DELIVERED',
  FAILED = 'FAILED',
}

// The delivery log: one document per (event, subscription). Every attempt updates it.
@Schema({ timestamps: true, collection: 'webhook_deliveries' })
export class WebhookDelivery {
  @Prop({ required: true, unique: true }) eventId: string; // crypto.randomUUID(); the receiver dedupes on it
  @Prop({ required: true }) event: string;
  @Prop({ required: true }) subscriptionId: string;
  @Prop({ required: true }) url: string;
  @Prop({ type: MongooseSchema.Types.Mixed, required: true }) payload: Record<string, unknown>;
  @Prop({ required: true, enum: Object.values(DeliveryStatus), default: DeliveryStatus.PENDING })
  status: DeliveryStatus;
  @Prop({ required: true, default: 0 }) attempts: number;
  @Prop() lastStatusCode?: number;
  @Prop() lastError?: string;
  @Prop() nextRetryAt?: Date;
  @Prop() deliveredAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type WebhookDeliveryDocument = HydratedDocument<WebhookDelivery>;
export const WebhookDeliverySchema = SchemaFactory.createForClass(WebhookDelivery);
WebhookDeliverySchema.index({ status: 1, createdAt: -1 });
