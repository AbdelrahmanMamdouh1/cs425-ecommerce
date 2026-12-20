import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ShippingMethod, ShippingMethodSchema } from './schemas/shipping-method.schema';
import { ShippingMethodsController } from './shipping-methods.controller';
import { ShippingMethodsService } from './shipping-methods.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: ShippingMethod.name, schema: ShippingMethodSchema }])],
  controllers: [ShippingMethodsController],
  providers: [ShippingMethodsService],
  exports: [ShippingMethodsService], // ShipmentsModule uses it to check methodCode and etaDays
})
export class ShippingMethodsModule {}
