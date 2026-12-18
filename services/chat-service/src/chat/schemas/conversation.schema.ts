import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { CONVERSATION_STATUSES, ConversationStatus } from '../constants/chat.constants';

// Snapshot of the order (copied from order-service C8 when the conversation is opened).
// It is a copy, not a live link: chat_db never reads order_db.
@Schema({ _id: false })
export class OrderSnapshot {
  @Prop({ required: true }) orderId: string;
  @Prop({ required: true }) status: string;
  @Prop({ required: true }) total: number;
}
export const OrderSnapshotSchema = SchemaFactory.createForClass(OrderSnapshot);

@Schema({ timestamps: true, collection: 'conversations' })
export class Conversation {
  @Prop({ required: true }) customerId: string;
  @Prop({ required: true }) customerName: string;
  @Prop() agentId?: string;
  @Prop() agentName?: string;
  @Prop({ required: true }) topicCode: string;
  @Prop({ required: true, minlength: 3, maxlength: 120 }) subject: string;
  @Prop({ type: OrderSnapshotSchema }) order?: OrderSnapshot;
  @Prop({ required: true, enum: CONVERSATION_STATUSES, default: ConversationStatus.OPEN }) status: ConversationStatus;
  @Prop({ required: true, default: () => new Date() }) lastMessageAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ConversationDocument = HydratedDocument<Conversation>;
export const ConversationSchema = SchemaFactory.createForClass(Conversation);
ConversationSchema.index({ customerId: 1 }); // "my conversations"
ConversationSchema.index({ status: 1, lastMessageAt: -1 }); // agent console: waiting / assigned lists
