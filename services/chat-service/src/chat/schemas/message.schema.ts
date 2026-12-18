import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { MAX_MESSAGE_LENGTH, SenderRole } from '../constants/chat.constants';

@Schema({ timestamps: true, collection: 'messages' })
export class Message {
  @Prop({ required: true }) conversationId: string;
  @Prop({ required: true }) senderId: string;
  @Prop({ required: true }) senderName: string;
  @Prop({ required: true, enum: ['customer', 'agent'] }) senderRole: SenderRole;
  @Prop({ required: true, minlength: 1, maxlength: MAX_MESSAGE_LENGTH }) text: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type MessageDocument = HydratedDocument<Message>;
export const MessageSchema = SchemaFactory.createForClass(Message);
// History of one conversation in time order.
MessageSchema.index({ conversationId: 1, createdAt: 1 });
