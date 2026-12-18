import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WebhookDelivery, WebhookDeliverySchema } from './schemas/webhook-delivery.schema';
import { WebhookSubscription, WebhookSubscriptionSchema } from './schemas/webhook-subscription.schema';
import { WebhookDispatcherService } from './webhook-dispatcher.service';
import { WebhookSubscriptionsService } from './webhook-subscriptions.service';
import { WebhooksAdminController } from './webhooks-admin.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: WebhookSubscription.name, schema: WebhookSubscriptionSchema },
      { name: WebhookDelivery.name, schema: WebhookDeliverySchema },
    ]),
    HttpModule.register({ timeout: 5000 }),
  ],
  controllers: [WebhooksAdminController],
  providers: [WebhookDispatcherService, WebhookSubscriptionsService],
  exports: [WebhookDispatcherService],
})
export class WebhooksModule {}
