'use client';
// Live stock badge + quantity + "Add to cart" on the product page, connected:
// LiveStock (long polling) reports every stock change → the button is disabled when nothing is left,
// and the quantity stepper cannot go above the units available.
import { useState } from 'react';
import AddToCartButton from './AddToCartButton';
import LiveStock from './LiveStock';
import type { StockView } from './types';

export default function ProductPurchase({ productId }: { productId: string }) {
  const [stock, setStock] = useState<StockView | null>(null);
  return (
    <div className="space-y-5">
      <LiveStock productId={productId} onStockChange={setStock} />
      <AddToCartButton productId={productId} showQuantity disabled={stock !== null && !stock.inStock} maxQuantity={stock?.available} />
    </div>
  );
}
