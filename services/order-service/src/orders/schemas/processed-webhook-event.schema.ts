import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// One document per webhook event that was processed successfully.
// The unique index on eventId is what makes webhook processing idempotent.
@Schema({ collection: 'processed_webhook_events' })
export class ProcessedWebhookEvent {
  @Prop({ required: true, unique: true }) eventId: string;
  @Prop({ required: true }) type: string;
  @Prop({ required: true, default: () => new Date() }) receivedAt: Date;
}

export type ProcessedWebhookEventDocument = HydratedDocument<ProcessedWebhookEvent>;
export const ProcessedWebhookEventSchema = SchemaFactory.createForClass(ProcessedWebhookEvent);
