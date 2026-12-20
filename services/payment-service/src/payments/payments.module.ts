import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { OrderClient } from './clients/order.client';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { Payment, PaymentSchema } from './schemas/payment.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Payment.name, schema: PaymentSchema }]),
    HttpModule.register({ timeout: 5000 }), // 5 s timeout on every call to order-service
    WebhooksModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, OrderClient],
})
export class PaymentsModule {}
