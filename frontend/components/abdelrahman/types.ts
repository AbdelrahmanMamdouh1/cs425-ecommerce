// Types for Abdelrahman's pages (match the JSON returned by catalog-service and inventory-service).
export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  categoryId: string;
  images: string[];
  isActive: boolean;
}

export interface StockView {
  productId: string;
  quantity: number;
  reserved: number;
  available: number;
  inStock: boolean;
  lowStock: boolean;
  lowStockThreshold: number;
  version: number;
  updatedAt?: string;
}

export type ProductChanges = { changed: true; stock: StockView } | { changed: false; version: number };
export interface FeedChanges {
  changed: boolean;
  items: StockView[];
  serverTime: number;
}

export const formatPrice = (n: number) => `${n.toFixed(2)} EGP`;

/** Banner photo for each demo category: a photo of one of its own products (DummyJSON, same source as the seed). */
const CATEGORY_IMAGES: Record<string, string> = {
  men: 'https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/1.webp',
  women: 'https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/1.webp',
  electronics: 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods-max-silver/1.webp',
  home: 'https://cdn.dummyjson.com/product-images/home-decoration/table-lamp/1.webp',
  sports: 'https://cdn.dummyjson.com/product-images/sports-accessories/basketball/1.webp',
  beauty: 'https://cdn.dummyjson.com/product-images/fragrances/chanel-coco-noir-eau-de/1.webp',
};

/** Category tile photo; a category created later by an admin gets a neutral placeholder. */
export const categoryImage = (slug: string) =>
  CATEGORY_IMAGES[slug] ?? `https://picsum.photos/seed/category-${slug}/900/675`;
