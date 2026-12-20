import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogClient } from './clients/catalog.client';
import { Wishlist, WishlistSchema } from './schemas/wishlist.schema';
import { WishlistController } from './wishlist.controller';
import { WishlistService } from './wishlist.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Wishlist.name, schema: WishlistSchema }]),
    // Calls to Catalog give up after 5 s (a sleeping free-tier service must not hang our requests).
    HttpModule.register({ timeout: 5000 }),
  ],
  controllers: [WishlistController],
  providers: [WishlistService, CatalogClient],
})
export class WishlistModule {}
