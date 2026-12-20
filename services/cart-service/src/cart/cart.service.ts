import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CatalogClient } from './clients/catalog.client';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { ParseQuantityPipe } from './pipes/parse-quantity.pipe';
import { Cart, CartItem } from './schemas/cart.schema';

const MAX_QUANTITY = ParseQuantityPipe.MAX; // 20

/** What the user endpoints return. subtotal and itemCount are computed, never stored. */
export interface CartResponse {
  userId: string;
  items: CartItem[];
  subtotal: number;
  itemCount: number;
  updatedAt?: Date;
}

/** Contract C3 (for the Order service). */
export interface InternalCartResponse {
  userId: string;
  items: { productId: string; name: string; price: number; quantity: number }[];
  subtotal: number;
}

export interface PopularProduct {
  productId: string;
  name: string;
  timesInCarts: number;
  totalQuantity: number;
}

/** subtotal rounded to 2 decimals (EPSILON avoids 1.005 → 1.00 floating-point surprises). */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// All business logic of the Cart Service. userId always comes from the JWT (controller), never from the body.
@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name) private readonly carts: Model<Cart>,
    private readonly catalog: CatalogClient,
  ) {}

  /** GET /cart — a user without a cart gets an empty cart (never 404). */
  async getCart(userId: string): Promise<CartResponse> {
    const cart = await this.carts.findOne({ userId }).lean<Cart>();
    return this.toResponse(cart, userId);
  }

  /**
   * POST /cart/items — add a product, or increase its quantity if it is already in the cart.
   * Each step is ONE atomic MongoDB update, so two clicks at the same time can't create two carts
   * or lose an increase.
   */
  async addItem(userId: string, dto: AddCartItemDto): Promise<CartResponse> {
    // 1. Ask Catalog for the product (404 / 502 come from CatalogClient).
    const product = await this.catalog.getProduct(dto.productId);
    if (!product.isActive) throw new BadRequestException('Product is not available');

    const snapshot = { name: product.name, price: product.price, image: product.images?.[0] };

    // 2. Make sure the cart exists (upsert: created only if missing).
    await this.carts.updateOne({ userId }, { $setOnInsert: { userId, items: [] } }, { upsert: true });

    // 3a. Already in the cart AND the new total stays ≤ 20 → increase the quantity, refresh the snapshot.
    let cart = await this.carts
      .findOneAndUpdate(
        { userId, items: { $elemMatch: { productId: dto.productId, quantity: { $lte: MAX_QUANTITY - dto.quantity } } } },
        {
          $inc: { 'items.$.quantity': dto.quantity },
          $set: { 'items.$.name': snapshot.name, 'items.$.price': snapshot.price, 'items.$.image': snapshot.image },
        },
        { new: true },
      )
      .lean<Cart>();

    // 3b. Not in the cart yet → push a new line.
    if (!cart) {
      cart = await this.carts
        .findOneAndUpdate(
          { userId, 'items.productId': { $ne: dto.productId } },
          { $push: { items: { productId: dto.productId, ...snapshot, quantity: dto.quantity } } },
          { new: true },
        )
        .lean<Cart>();
    }

    // 3c. Neither matched: the product is in the cart but the total would go above 20.
    if (!cart) {
      throw new BadRequestException(`quantity must not be greater than ${MAX_QUANTITY}`);
    }
    return this.toResponse(cart, userId);
  }

  /** PATCH /cart/items/:productId — set the quantity (already validated by ParseQuantityPipe). */
  async updateQuantity(userId: string, productId: string, quantity: number): Promise<CartResponse> {
    const cart = await this.carts
      .findOneAndUpdate(
        { userId, 'items.productId': productId },
        { $set: { 'items.$.quantity': quantity } },
        { new: true },
      )
      .lean<Cart>();
    if (!cart) throw new NotFoundException('Item not in cart');
    return this.toResponse(cart, userId);
  }

  /** DELETE /cart/items/:productId */
  async removeItem(userId: string, productId: string): Promise<CartResponse> {
    const cart = await this.carts
      .findOneAndUpdate({ userId, 'items.productId': productId }, { $pull: { items: { productId } } }, { new: true })
      .lean<Cart>();
    if (!cart) throw new NotFoundException('Item not in cart');
    return this.toResponse(cart, userId);
  }

  /** DELETE /cart and contract C4 (DELETE /internal/cart/:userId). Emptying an empty cart is fine. */
  async clear(userId: string): Promise<void> {
    await this.carts.updateOne({ userId }, { $set: { items: [] } });
  }

  /** Contract C3: GET /internal/cart/:userId — the cart for checkout. */
  async getForOrder(userId: string): Promise<InternalCartResponse> {
    const { items, subtotal } = await this.getCart(userId);
    return {
      userId,
      items: items.map((i) => ({ productId: i.productId, name: i.name, price: i.price, quantity: i.quantity })),
      subtotal,
    };
  }

  /** GET /cart/stats/popular — products that appear in the most carts (ISR page /trending). */
  async popular(limit = 10): Promise<PopularProduct[]> {
    const rows = await this.carts.aggregate<{ _id: string; name: string; timesInCarts: number; totalQuantity: number }>([
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          timesInCarts: { $sum: 1 },
          totalQuantity: { $sum: '$items.quantity' },
        },
      },
      { $sort: { timesInCarts: -1, totalQuantity: -1 } },
      { $limit: limit },
    ]);
    return rows.map((r) => ({ productId: r._id, name: r.name, timesInCarts: r.timesInCarts, totalQuantity: r.totalQuantity }));
  }

  /** Adds subtotal and itemCount (computed on every read, not stored). */
  private toResponse(cart: Cart | null, userId: string): CartResponse {
    const items: CartItem[] = (cart?.items ?? []).map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      ...(i.image ? { image: i.image } : {}),
      quantity: i.quantity,
    }));
    return {
      userId,
      items,
      subtotal: round2(items.reduce((sum, i) => sum + i.price * i.quantity, 0)),
      itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
      ...(cart?.updatedAt ? { updatedAt: cart.updatedAt } : {}),
    };
  }
}
