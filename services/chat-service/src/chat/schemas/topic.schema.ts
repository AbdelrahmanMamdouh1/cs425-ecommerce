import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true, collection: 'topics' })
export class Topic {
  @Prop({ required: true, unique: true }) code: string;
  @Prop({ required: true }) title: string;
  @Prop({ required: true }) description: string;
}

export type TopicDocument = HydratedDocument<Topic>;
export const TopicSchema = SchemaFactory.createForClass(Topic);
