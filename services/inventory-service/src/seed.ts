// Gives every catalog product some stock (random 5–40) if it has none yet: npm run seed
// Run it AFTER seeding catalog-service. Uses CATALOG_SERVICE_URL from .env.
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { CatalogClient } from './inventory/clients/catalog.client';
import { InventoryService } from './inventory/inventory.service';

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const logger = new Logger('Seed');
  try {
    const products = await app.get(CatalogClient).listProducts(50);
    const inventory = app.get(InventoryService);
    let created = 0;
    for (const p of products) {
      const quantity = 5 + Math.floor(Math.random() * 36);
      if (await inventory.seedIfMissing(p.id, quantity)) {
        created++;
        logger.log(`${p.name}: ${quantity} units`);
      }
    }
    logger.log(`Stock created for ${created} product(s); ${products.length - created} already had stock.`);
  } finally {
    await app.close();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
