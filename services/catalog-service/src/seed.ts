// Demo data for the whole team: npm run seed   (online, after build: npm run seed:prod)
// Idempotent: running it again does not create duplicates (categories and products are matched by slug).
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { CategoriesService } from './categories/categories.service';
import { ProductsService } from './products/products.service';
import { slugify } from './shared-in-service/utils/slugify';

const CATEGORIES = [
  { name: 'Men', description: 'Clothing and accessories for men' },
  { name: 'Women', description: 'Clothing and accessories for women' },
  { name: 'Electronics', description: 'Headphones, chargers, gadgets' },
  { name: 'Home', description: 'Lamps, mugs, decoration' },
];

const PRODUCTS: Array<{ name: string; category: string; price: number; description: string }> = [
  { name: 'Blue T-Shirt', category: 'Men', price: 249.99, description: '100% cotton, regular fit, everyday comfort.' },
  { name: 'Slim Fit Jeans', category: 'Men', price: 899, description: 'Stretch denim, dark wash, slim fit.' },
  { name: 'Leather Belt', category: 'Men', price: 349.5, description: 'Genuine leather belt with a steel buckle.' },
  { name: 'Summer Dress', category: 'Women', price: 1199, description: 'Light floral dress for warm days.' },
  { name: 'Knit Cardigan', category: 'Women', price: 949, description: 'Soft knit cardigan with wooden buttons.' },
  { name: 'Canvas Tote Bag', category: 'Women', price: 299, description: 'Durable canvas bag with inner pocket.' },
  { name: 'Wireless Headphones', category: 'Electronics', price: 1299, description: 'Bluetooth 5.3, 30-hour battery, noise reduction.' },
  { name: 'Fast Charger 30W', category: 'Electronics', price: 459, description: 'USB-C power delivery charger, 30 watts.' },
  { name: 'Smart Watch', category: 'Electronics', price: 2499, description: 'Heart-rate, steps and notifications on your wrist.' },
  { name: 'Desk Lamp', category: 'Home', price: 549, description: 'LED desk lamp with three brightness levels.' },
  { name: 'Ceramic Mug', category: 'Home', price: 129, description: 'Handmade ceramic mug, 350 ml.' },
  { name: 'Cotton Throw Blanket', category: 'Home', price: 699, description: 'Soft cotton blanket, 130 x 170 cm.' },
];

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const logger = new Logger('Seed');
  try {
    const categories = app.get(CategoriesService);
    const products = app.get(ProductsService);

    const categoryIds = new Map<string, any>();
    for (const c of CATEGORIES) {
      const doc = await categories.upsert(c.name, c.description);
      categoryIds.set(c.name, doc!._id);
    }
    logger.log(`${CATEGORIES.length} categories ready`);

    for (const p of PRODUCTS) {
      const slug = slugify(p.name);
      const doc = await products.upsertForSeed({
        name: p.name,
        description: p.description,
        price: p.price,
        categoryId: categoryIds.get(p.category),
        images: [`https://picsum.photos/seed/${slug}/600`],
      });
      logger.log(`${doc!._id.toString()}  ${p.name}`);
    }
    logger.log(`${PRODUCTS.length} products ready`);
  } finally {
    await app.close();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
