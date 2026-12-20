import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type StockDocument = HydratedDocument<Stock>;

/** Stock of ONE product. available = quantity − reserved (computed, not stored). */
@Schema({ timestamps: true, collection: 'stock' })
export class Stock {
  @Prop({ required: true, unique: true })
  productId: string;

  /** Units physically on hand. */
  @Prop({ required: true, min: 0, default: 0 })
  quantity: number;

  /** Units held for unpaid orders (reservations). */
  @Prop({ required: true, min: 0, default: 0 })
  reserved: number;

  @Prop({ required: true, min: 0, default: 5 })
  lowStockThreshold: number;

  /** True after a LOW_STOCK alert was sent, so admins get one alert per crossing. */
  @Prop({ default: false })
  lowStockNotified: boolean;

  /** Increases on EVERY change. Long-polling clients ask "anything newer than version N?". */
  @Prop({ required: true, default: 0 })
  version: number;
}

export const StockSchema = SchemaFactory.createForClass(Stock);
StockSchema.index({ updatedAt: -1 });
