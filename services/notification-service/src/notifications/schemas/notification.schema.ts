import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AUDIENCES, Audience, NOTIFICATION_TYPES, NotificationTypeCode } from '../constants/notification-types';

// One message for one user (audience "user") or for every admin (audience "admin").
@Schema({ timestamps: true, collection: 'notifications' })
export class Notification {
  @Prop({ type: String, required: true, enum: AUDIENCES })
  audience: Audience;

  // Required only when audience === 'user' (Mongoose calls this function with the document as "this").
  @Prop({
    type: String,
    required: function (this: { audience?: string }) {
      return this.audience === 'user';
    },
  })
  userId?: string;

  @Prop({ type: String, required: true, enum: NOTIFICATION_TYPES })
  type: NotificationTypeCode;

  @Prop({ type: String, required: true, minlength: 3, maxlength: 100 })
  title: string;

  @Prop({ type: String, required: true, minlength: 1, maxlength: 500 })
  message: string;

  // Optional relative link inside the shop, e.g. /orders/665f...
  @Prop({ type: String })
  link?: string;

  @Prop({ type: Boolean, default: false })
  read: boolean;

  // Added automatically by timestamps: true
  createdAt?: Date;
  updatedAt?: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);

// Indexes used by the queries in NotificationsService (unread-count is polled every 10 s, so it must be cheap).
NotificationSchema.index({ userId: 1, read: 1 });
NotificationSchema.index({ audience: 1, read: 1 });
NotificationSchema.index({ createdAt: -1 });
