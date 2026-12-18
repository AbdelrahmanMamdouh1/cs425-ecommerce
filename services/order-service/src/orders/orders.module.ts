import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InternalOrdersController } from './internal-orders.controller';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { Order, OrderSchema } from './schemas/order.schema';
import {
  ProcessedWebhookEvent,
  ProcessedWebhookEventSchema,
} from './schemas/processed-webhook-event.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Order.name, schema: OrderSchema },
      { name: ProcessedWebhookEvent.name, schema: ProcessedWebhookEventSchema },
    ]),
  ],
  controllers: [OrdersController, InternalOrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
