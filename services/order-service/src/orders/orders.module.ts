import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CartClient } from './clients/cart.client';
import { InventoryClient } from './clients/inventory.client';
import { NotificationClient } from './clients/notification.client';
import { ShippingClient } from './clients/shipping.client';
import { InternalOrdersController } from './internal-orders.controller';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { WebhooksController } from './webhooks.controller';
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
    HttpModule.register({ timeout: 5000 }), // 5 s timeout on every call to a teammate service
  ],
  controllers: [OrdersController, InternalOrdersController, WebhooksController],
  providers: [OrdersService, CartClient, InventoryClient, ShippingClient, NotificationClient],
})
export class OrdersModule {}
