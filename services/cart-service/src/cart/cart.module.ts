import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { MongooseModule } from '@nestjs/mongoose';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { CatalogClient } from './clients/catalog.client';
import { InternalCartController } from './internal-cart.controller';
import { Cart, CartSchema } from './schemas/cart.schema';

// Groups the cart feature: the carts collection, HTTP client for Catalog, 2 controllers, the service.
@Module({
  imports: [
    MongooseModule.forFeature([{ name: Cart.name, schema: CartSchema }]),
    HttpModule.register({ timeout: 5000 }), // teammate calls fail after 5 s (→ 502)
  ],
  controllers: [CartController, InternalCartController],
  providers: [CartService, CatalogClient],
})
export class CartModule {}
