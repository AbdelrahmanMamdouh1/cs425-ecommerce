import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogClient } from './clients/catalog.client';
import { NotificationClient } from './clients/notification.client';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { Stock, StockSchema } from './schemas/stock.schema';
import { StockWatchService } from './stock-watch.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Stock.name, schema: StockSchema }]),
    HttpModule.register({ timeout: 5000 }),
  ],
  controllers: [InventoryController],
  providers: [InventoryService, StockWatchService, CatalogClient, NotificationClient],
  // ReservationsModule needs the Stock model and afterChangeById().
  exports: [InventoryService, MongooseModule, CatalogClient],
})
export class InventoryModule {}
