import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AUDIENCES, Audience } from '../constants/notification-types';

// Help data for the /notification-types page: one row per allowed notification type.
@Schema({ timestamps: true, collection: 'notification_types' })
export class NotificationType {
  @Prop({ type: String, required: true, unique: true })
  code: string;

  @Prop({ type: String, required: true })
  description: string;

  @Prop({ type: String, required: true, enum: AUDIENCES })
  audience: Audience;
}

export type NotificationTypeDocument = HydratedDocument<NotificationType>;
export const NotificationTypeSchema = SchemaFactory.createForClass(NotificationType);
