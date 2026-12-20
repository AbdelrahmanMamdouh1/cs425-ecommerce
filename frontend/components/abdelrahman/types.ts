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
