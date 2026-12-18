import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const WEBHOOK_EVENTS = ['payment.succeeded', 'payment.failed'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

// "Send these events to this URL, signed with this secret."
@Schema({ timestamps: true, collection: 'webhook_subscriptions' })
export class WebhookSubscription {
  @Prop({ required: true }) url: string;
  @Prop({ type: [String], required: true }) events: string[];
  // select: false -> the secret is never returned by normal queries (so never by the admin API).
  @Prop({ required: true, select: false }) secret: string;
  @Prop({ required: true, default: true }) active: boolean;
  @Prop({ default: '' }) description: string;
}

export type WebhookSubscriptionDocument = HydratedDocument<WebhookSubscription>;
export const WebhookSubscriptionSchema = SchemaFactory.createForClass(WebhookSubscription);
WebhookSubscriptionSchema.index({ url: 1 });
