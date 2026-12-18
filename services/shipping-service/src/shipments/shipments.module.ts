import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ShippingMethodsModule } from '../shipping-methods/shipping-methods.module';
import { NotificationClient } from './clients/notification.client';
import { OrderClient } from './clients/order.client';
import { InternalShipmentsController } from './internal-shipments.controller';
import { Shipment, ShipmentSchema } from './schemas/shipment.schema';
import { ShipmentsController } from './shipments.controller';
import { ShipmentsService } from './shipments.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Shipment.name, schema: ShipmentSchema }]),
    HttpModule.register({ timeout: 5000 }), // every call to a teammate gives up after 5 s
    ShippingMethodsModule,
  ],
  controllers: [ShipmentsController, InternalShipmentsController],
  providers: [ShipmentsService, OrderClient, NotificationClient],
})
export class ShipmentsModule {}
