// Demo data for the whole team: npm run seed   (online, after build: npm run seed:prod)
// Idempotent: running it again does not create duplicates (categories and products are matched by slug) and refreshes
// the demo data (descriptions, photos) to the values below.
// Then run `npm run seed` in inventory-service to give every product some stock.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { CategoriesService } from './categories/categories.service';
import { ProductsService } from './products/products.service';

const CATEGORIES = [
  { name: 'Men', description: 'Shirts, T-shirts, sneakers and watches for men' },
  { name: 'Women', description: 'Dresses, bags, heels and backpacks for women' },
  { name: 'Electronics', description: 'Headphones, earbuds, chargers, smart speakers and watches' },
  { name: 'Home', description: 'Lamps, kitchen, plants and decoration' },
  { name: 'Sports', description: 'Balls, rackets, gloves, helmets and trainers' },
  { name: 'Beauty', description: 'Fragrance, make-up and personal care' },
];

/**
 * Product photos come from DummyJSON (https://dummyjson.com), a free public test-data API, so every photo shows the
 * product it belongs to. "formerly" = the product's name in the first version of this seed: the seed renames that
 * product instead of creating a new one (same id → stock, reviews and orders stay linked).
 */
type SeedProduct = { name: string; category: string; price: number; description: string; images: string[]; formerly?: string };

const PRODUCTS: SeedProduct[] = [
  // Men
  { name: 'Short Sleeve Shirt', category: 'Men', price: 249.99, formerly: 'Blue T-Shirt',
    description: 'Lightweight short-sleeve shirt in breathable cotton.\nRegular fit with a classic collar, easy to iron.',
    images: ['https://cdn.dummyjson.com/product-images/mens-shirts/man-short-sleeve-shirt/1.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/man-short-sleeve-shirt/2.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/man-short-sleeve-shirt/3.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/man-short-sleeve-shirt/4.webp'] },
  { name: 'Plaid Flannel Shirt', category: 'Men', price: 899, formerly: 'Slim Fit Jeans',
    description: 'Soft brushed-flannel shirt in a timeless plaid.\nTwo chest pockets, warm enough for cool evenings.',
    images: ['https://cdn.dummyjson.com/product-images/mens-shirts/man-plaid-shirt/1.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/man-plaid-shirt/2.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/man-plaid-shirt/3.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/man-plaid-shirt/4.webp'] },
  { name: 'Leather Strap Watch', category: 'Men', price: 349.5, formerly: 'Leather Belt',
    description: 'Analogue watch with a genuine brown leather strap.\nStainless-steel case, water resistant to 30 m.',
    images: ['https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/1.webp', 'https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/2.webp', 'https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/3.webp'] },
  { name: 'Check Oxford Shirt', category: 'Men', price: 699, formerly: 'Oxford Shirt',
    description: 'Button-down shirt in a blue and black check.\nWorks with a blazer or rolled-up sleeves.',
    images: ['https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/1.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/2.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/3.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/4.webp'] },
  { name: 'Graphic T-Shirt', category: 'Men', price: 799, formerly: 'Hooded Sweatshirt',
    description: 'Black crew-neck T-shirt with a bold front print.\n100% cotton, pre-shrunk, soft enough for every day.',
    images: ['https://cdn.dummyjson.com/product-images/mens-shirts/gigabyte-aorus-men-tshirt/1.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/gigabyte-aorus-men-tshirt/2.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/gigabyte-aorus-men-tshirt/3.webp', 'https://cdn.dummyjson.com/product-images/mens-shirts/gigabyte-aorus-men-tshirt/4.webp'] },
  { name: 'Casual Sneakers', category: 'Men', price: 1099, formerly: 'Canvas Sneakers',
    description: 'Off-white sneakers with red details and a cushioned insole.\nRubber sole for grip and durability.',
    images: ['https://cdn.dummyjson.com/product-images/mens-shoes/sports-sneakers-off-white-&-red/1.webp', 'https://cdn.dummyjson.com/product-images/mens-shoes/sports-sneakers-off-white-&-red/2.webp', 'https://cdn.dummyjson.com/product-images/mens-shoes/sports-sneakers-off-white-&-red/3.webp', 'https://cdn.dummyjson.com/product-images/mens-shoes/sports-sneakers-off-white-&-red/4.webp'] },
  // Women
  { name: 'Summer Dress', category: 'Women', price: 1199,
    description: 'Light, airy summer dress with a flowing skirt.\nAdjustable straps and a flattering waist.',
    images: ['https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/1.webp', 'https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/2.webp', 'https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/3.webp', 'https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/4.webp'] },
  { name: 'Grey Midi Dress', category: 'Women', price: 949, formerly: 'Knit Cardigan',
    description: 'Elegant grey midi dress in a soft stretch fabric.\nFrom office days to evening dinners.',
    images: ['https://cdn.dummyjson.com/product-images/tops/gray-dress/1.webp', 'https://cdn.dummyjson.com/product-images/tops/gray-dress/2.webp', 'https://cdn.dummyjson.com/product-images/tops/gray-dress/3.webp', 'https://cdn.dummyjson.com/product-images/tops/gray-dress/4.webp'] },
  { name: 'Black Leather Handbag', category: 'Women', price: 299, formerly: 'Canvas Tote Bag',
    description: 'Structured black handbag in smooth faux leather.\nZip top, inner pockets and a detachable strap.',
    images: ['https://cdn.dummyjson.com/product-images/womens-bags/women-handbag-black/1.webp', 'https://cdn.dummyjson.com/product-images/womens-bags/women-handbag-black/2.webp', 'https://cdn.dummyjson.com/product-images/womens-bags/women-handbag-black/3.webp'] },
  { name: 'White Mini Backpack', category: 'Women', price: 549, formerly: 'Silk Scarf',
    description: 'Compact white backpack in faux leather.\nAdjustable straps and a zipped front pocket.',
    images: ['https://cdn.dummyjson.com/product-images/womens-bags/white-faux-leather-backpack/1.webp', 'https://cdn.dummyjson.com/product-images/womens-bags/white-faux-leather-backpack/2.webp', 'https://cdn.dummyjson.com/product-images/womens-bags/white-faux-leather-backpack/3.webp'] },
  { name: 'Classic Heels', category: 'Women', price: 1899, formerly: 'Leather Ankle Boots',
    description: 'Pointed-toe heels with a comfortable padded insole.\nA timeless pair for work and events.',
    images: ['https://cdn.dummyjson.com/product-images/womens-shoes/calvin-klein-heel-shoes/1.webp', 'https://cdn.dummyjson.com/product-images/womens-shoes/calvin-klein-heel-shoes/2.webp', 'https://cdn.dummyjson.com/product-images/womens-shoes/calvin-klein-heel-shoes/3.webp', 'https://cdn.dummyjson.com/product-images/womens-shoes/calvin-klein-heel-shoes/4.webp'] },
  { name: 'Blue Day Dress', category: 'Women', price: 649, formerly: 'Linen Blouse',
    description: 'Relaxed blue day dress with short sleeves.\nBreathable fabric for warm days.',
    images: ['https://cdn.dummyjson.com/product-images/tops/blue-frock/1.webp', 'https://cdn.dummyjson.com/product-images/tops/blue-frock/2.webp', 'https://cdn.dummyjson.com/product-images/tops/blue-frock/3.webp', 'https://cdn.dummyjson.com/product-images/tops/blue-frock/4.webp'] },
  // Electronics
  { name: 'Wireless Headphones', category: 'Electronics', price: 1299,
    description: 'Over-ear Bluetooth headphones with active noise cancellation.\nUp to 20 hours of battery and spatial audio.',
    images: ['https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods-max-silver/1.webp'] },
  { name: 'Fast Charger 30W', category: 'Electronics', price: 459,
    description: 'Compact USB-C power adapter with fast charging.\nCharges a phone to 50% in about 30 minutes.',
    images: ['https://cdn.dummyjson.com/product-images/mobile-accessories/apple-iphone-charger/1.webp', 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-iphone-charger/2.webp'] },
  { name: 'Smart Watch', category: 'Electronics', price: 2499,
    description: 'Heart-rate, sleep and activity tracking on a bright display.\nWater resistant, with notifications on your wrist.',
    images: ['https://cdn.dummyjson.com/product-images/mobile-accessories/apple-watch-series-4-gold/1.webp', 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-watch-series-4-gold/2.webp', 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-watch-series-4-gold/3.webp'] },
  { name: 'Smart Speaker', category: 'Electronics', price: 899, formerly: 'Bluetooth Speaker',
    description: 'Voice-controlled smart speaker with 360° sound.\nPlays music, answers questions and controls smart lights.',
    images: ['https://cdn.dummyjson.com/product-images/mobile-accessories/amazon-echo-plus/1.webp', 'https://cdn.dummyjson.com/product-images/mobile-accessories/amazon-echo-plus/2.webp'] },
  { name: 'Wireless Earbuds', category: 'Electronics', price: 1499,
    description: 'True wireless earbuds with a pocket charging case.\nQuick pairing and up to 24 hours with the case.',
    images: ['https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/1.webp', 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/2.webp', 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/3.webp'] },
  { name: 'Magnetic Power Bank', category: 'Electronics', price: 749, formerly: 'Power Bank 20000mAh',
    description: 'Magnetic battery pack that snaps to the back of your phone.\nWireless charging on the go.',
    images: ['https://cdn.dummyjson.com/product-images/mobile-accessories/apple-magsafe-battery-pack/1.webp', 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-magsafe-battery-pack/2.webp'] },
  // Home
  { name: 'Desk Lamp', category: 'Home', price: 549,
    description: 'Elegant table lamp with a soft fabric shade.\nWarm light for reading and relaxing.',
    images: ['https://cdn.dummyjson.com/product-images/home-decoration/table-lamp/1.webp'] },
  { name: 'Black Travel Cup', category: 'Home', price: 129, formerly: 'Ceramic Mug',
    description: 'Matte black aluminium cup, light and unbreakable.\nGreat for coffee at home or on the go.',
    images: ['https://cdn.dummyjson.com/product-images/kitchen-accessories/black-aluminium-cup/1.webp', 'https://cdn.dummyjson.com/product-images/kitchen-accessories/black-aluminium-cup/2.webp'] },
  { name: 'Ceramic Plant Pot', category: 'Home', price: 699, formerly: 'Cotton Throw Blanket',
    description: 'Minimal ceramic plant pot with a drainage hole.\nBrings green life to any shelf or desk.',
    images: ['https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/1.webp', 'https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/2.webp', 'https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/3.webp', 'https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/4.webp'] },
  { name: 'Decorative Plant', category: 'Home', price: 249, formerly: 'Scented Candle',
    description: 'Decorative showpiece plant that never needs watering.\nAdds a fresh touch to living rooms and offices.',
    images: ['https://cdn.dummyjson.com/product-images/home-decoration/house-showpiece-plant/1.webp', 'https://cdn.dummyjson.com/product-images/home-decoration/house-showpiece-plant/2.webp', 'https://cdn.dummyjson.com/product-images/home-decoration/house-showpiece-plant/3.webp'] },
  { name: 'Family Photo Frame', category: 'Home', price: 199, formerly: 'Linen Cushion Cover',
    description: 'Family-tree frame that holds several photos.\nA warm gift for parents and grandparents.',
    images: ['https://cdn.dummyjson.com/product-images/home-decoration/family-tree-photo-frame/1.webp'] },
  { name: 'Countertop Blender', category: 'Home', price: 1149, formerly: 'Coffee Grinder',
    description: 'Powerful countertop blender for smoothies and soups.\nStainless-steel blades and several speed settings.',
    images: ['https://cdn.dummyjson.com/product-images/kitchen-accessories/boxed-blender/1.webp', 'https://cdn.dummyjson.com/product-images/kitchen-accessories/boxed-blender/2.webp', 'https://cdn.dummyjson.com/product-images/kitchen-accessories/boxed-blender/3.webp', 'https://cdn.dummyjson.com/product-images/kitchen-accessories/boxed-blender/4.webp'] },
  // Sports
  { name: 'Tennis Racket', category: 'Sports', price: 499, formerly: 'Yoga Mat',
    description: 'Lightweight tennis racket with a comfortable grip.\nGood control and power for beginners and club players.',
    images: ['https://cdn.dummyjson.com/product-images/sports-accessories/tennis-racket/1.webp'] },
  { name: 'Running Shoes', category: 'Sports', price: 1799,
    description: 'Lightweight trainers with a cushioned sole.\nBreathable upper for daily runs and the gym.',
    images: ['https://cdn.dummyjson.com/product-images/mens-shoes/puma-future-rider-trainers/1.webp', 'https://cdn.dummyjson.com/product-images/mens-shoes/puma-future-rider-trainers/2.webp', 'https://cdn.dummyjson.com/product-images/mens-shoes/puma-future-rider-trainers/3.webp', 'https://cdn.dummyjson.com/product-images/mens-shoes/puma-future-rider-trainers/4.webp'] },
  { name: 'Basketball', category: 'Sports', price: 2199, formerly: 'Adjustable Dumbbells',
    description: 'Official size 7 basketball with a deep-channel grip.\nFor indoor and outdoor courts.',
    images: ['https://cdn.dummyjson.com/product-images/sports-accessories/basketball/1.webp'] },
  { name: 'Football', category: 'Sports', price: 349, formerly: 'Insulated Water Bottle',
    description: 'Size 5 match football with a durable stitched cover.\nTrue flight on grass and turf.',
    images: ['https://cdn.dummyjson.com/product-images/sports-accessories/football/1.webp'] },
  { name: 'Baseball Glove', category: 'Sports', price: 279, formerly: 'Resistance Bands Set',
    description: 'Leather baseball glove with a deep pocket.\nBroken-in feel and adjustable wrist strap.',
    images: ['https://cdn.dummyjson.com/product-images/sports-accessories/baseball-glove/1.webp', 'https://cdn.dummyjson.com/product-images/sports-accessories/baseball-glove/2.webp', 'https://cdn.dummyjson.com/product-images/sports-accessories/baseball-glove/3.webp'] },
  { name: 'Cricket Helmet', category: 'Sports', price: 1349, formerly: 'Hiking Backpack',
    description: 'Protective cricket helmet with a steel face grill.\nPadded lining and adjustable fit.',
    images: ['https://cdn.dummyjson.com/product-images/sports-accessories/cricket-helmet/1.webp', 'https://cdn.dummyjson.com/product-images/sports-accessories/cricket-helmet/2.webp', 'https://cdn.dummyjson.com/product-images/sports-accessories/cricket-helmet/3.webp', 'https://cdn.dummyjson.com/product-images/sports-accessories/cricket-helmet/4.webp'] },
  // Beauty
  { name: 'Natural Hand Soap', category: 'Beauty', price: 399, formerly: 'Vitamin C Serum',
    description: 'Gentle hand soap made with plant-based ingredients.\nCleans without drying the skin.',
    images: ['https://cdn.dummyjson.com/product-images/skin-care/attitude-super-leaves-hand-soap/1.webp', 'https://cdn.dummyjson.com/product-images/skin-care/attitude-super-leaves-hand-soap/2.webp', 'https://cdn.dummyjson.com/product-images/skin-care/attitude-super-leaves-hand-soap/3.webp'] },
  { name: 'Body & Face Lotion', category: 'Beauty', price: 449, formerly: 'Hydrating Face Cream',
    description: 'Fast-absorbing lotion for body and face.\nNon-greasy, 24-hour hydration.',
    images: ['https://cdn.dummyjson.com/product-images/skin-care/vaseline-men-body-and-face-lotion/1.webp', 'https://cdn.dummyjson.com/product-images/skin-care/vaseline-men-body-and-face-lotion/2.webp', 'https://cdn.dummyjson.com/product-images/skin-care/vaseline-men-body-and-face-lotion/3.webp'] },
  { name: 'Eau de Parfum', category: 'Beauty', price: 1599,
    description: 'Elegant oriental fragrance with warm, woody notes.\nLong-lasting eau de parfum, 100 ml.',
    images: ['https://cdn.dummyjson.com/product-images/fragrances/chanel-coco-noir-eau-de/1.webp', 'https://cdn.dummyjson.com/product-images/fragrances/chanel-coco-noir-eau-de/2.webp', 'https://cdn.dummyjson.com/product-images/fragrances/chanel-coco-noir-eau-de/3.webp'] },
  { name: 'Eyeshadow Palette', category: 'Beauty', price: 189, formerly: 'Bamboo Hair Brush',
    description: 'Eyeshadow palette with matte and shimmer shades.\nBuilt-in mirror for touch-ups anywhere.',
    images: ['https://cdn.dummyjson.com/product-images/beauty/eyeshadow-palette-with-mirror/1.webp'] },
  { name: 'Red Lipstick', category: 'Beauty', price: 159, formerly: 'Lip Balm Set',
    description: 'Creamy red lipstick with a satin finish.\nRich colour that lasts for hours.',
    images: ['https://cdn.dummyjson.com/product-images/beauty/red-lipstick/1.webp'] },
  { name: 'Shea Butter Body Wash', category: 'Beauty', price: 329, formerly: 'Sunscreen SPF 50',
    description: 'Moisturising body wash with shea butter.\nLeaves skin soft, smooth and lightly scented.',
    images: ['https://cdn.dummyjson.com/product-images/skin-care/olay-ultra-moisture-shea-butter-body-wash/1.webp', 'https://cdn.dummyjson.com/product-images/skin-care/olay-ultra-moisture-shea-butter-body-wash/2.webp', 'https://cdn.dummyjson.com/product-images/skin-care/olay-ultra-moisture-shea-butter-body-wash/3.webp'] },
];

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const categories = app.get(CategoriesService);
    const products = app.get(ProductsService);

    const categoryIds = new Map<string, any>();
    for (const c of CATEGORIES) {
      const doc = await categories.upsert(c.name, c.description);
      categoryIds.set(c.name, doc!._id);
    }
    console.log(`${CATEGORIES.length} categories ready`);

    for (const p of PRODUCTS) {
      const doc = await products.upsertForSeed({
        name: p.name,
        description: p.description,
        price: p.price,
        categoryId: categoryIds.get(p.category),
        images: p.images,
        formerly: p.formerly,
      });
      console.log(`${doc!._id.toString()}  ${p.name}`);
    }
    console.log(`${PRODUCTS.length} products ready`);
  } finally {
    await app.close();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
