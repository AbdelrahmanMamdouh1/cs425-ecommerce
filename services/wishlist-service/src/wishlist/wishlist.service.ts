import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CatalogClient } from './clients/catalog.client';
import { WISHLIST_MAX_ITEMS, Wishlist, WishlistDocument, WishlistItem } from './schemas/wishlist.schema';

/** One wishlist line in a response. name/price/image/isActive are missing when Catalog is unavailable. */
export interface WishlistItemView {
  productId: string;
  addedAt: Date;
  name?: string;
  price?: number;
  image?: string;
  isActive?: boolean;
}

/** Response of every wishlist endpoint that returns the list. */
export interface WishlistView {
  userId: string;
  count: number;
  catalogAvailable: boolean;
  items: WishlistItemView[];
}

@Injectable()
export class WishlistService {
  private readonly logger = new Logger(WishlistService.name);

  constructor(
    @InjectModel(Wishlist.name) private readonly wishlistModel: Model<WishlistDocument>,
    private readonly catalog: CatalogClient,
  ) {}

  /** GET /wishlist and GET /wishlist/users/:userId. No wishlist yet → empty list (never 404). */
  async getForUser(userId: string): Promise<WishlistView> {
    const wishlist = await this.wishlistModel.findOne({ userId }).lean().exec();
    return this.toView(userId, wishlist?.items ?? []);
  }

  /**
   * POST /wishlist/items — idempotent: adding a product twice keeps ONE copy and still answers 200.
   * The product must exist in Catalog (C1). Maximum WISHLIST_MAX_ITEMS products.
   */
  async addItem(userId: string, productId: string): Promise<WishlistView> {
    await this.catalog.getProduct(productId); // 404 "Product not found" / 502 if Catalog is down

    // 1) Make sure the user's wishlist exists (upsert creates it on the first add).
    try {
      await this.wishlistModel
        .updateOne({ userId }, { $setOnInsert: { userId, items: [] } }, { upsert: true })
        .exec();
    } catch (err) {
      // Two first adds at the same moment: the unique index lets only one upsert create the document.
      if ((err as { code?: number })?.code !== 11000) throw err;
    }

    // 2) ONE atomic update that only matches when the product is NOT yet in the list AND the list
    //    has fewer than 50 items ("items.49" = the 50th element does not exist). MongoDB checks and
    //    pushes in a single step, so two parallel requests can never create a duplicate or a 51st item.
    const updated = await this.wishlistModel
      .findOneAndUpdate(
        {
          userId,
          'items.productId': { $ne: productId },
          [`items.${WISHLIST_MAX_ITEMS - 1}`]: { $exists: false },
        },
        { $push: { items: { productId, addedAt: new Date() } } },
        { new: true },
      )
      .lean()
      .exec();

    if (updated) return this.toView(userId, updated.items);

    // 3) Nothing matched: either the product is already there (fine, idempotent) or the list is full.
    const current = await this.wishlistModel.findOne({ userId }).lean().exec();
    const items = current?.items ?? [];
    if (items.some((item) => item.productId === productId)) return this.toView(userId, items);
    throw new BadRequestException(`Wishlist is full (${WISHLIST_MAX_ITEMS} items)`);
  }

  /** DELETE /wishlist/items/:productId — atomic $pull; 404 when the product is not in the list. */
  async removeItem(userId: string, productId: string): Promise<WishlistView> {
    const updated = await this.wishlistModel
      .findOneAndUpdate(
        { userId, 'items.productId': productId },
        { $pull: { items: { productId } } },
        { new: true },
      )
      .lean()
      .exec();

    if (!updated) throw new NotFoundException('Product not in wishlist');
    return this.toView(userId, updated.items);
  }

  /** GET /wishlist/contains/:productId — for the heart icon on product cards. */
  async contains(userId: string, productId: string): Promise<{ inWishlist: boolean }> {
    const found = await this.wishlistModel.exists({ userId, 'items.productId': productId }).exec();
    return { inWishlist: Boolean(found) };
  }

  /**
   * Adds name, price, image and isActive with ONE Catalog batch call (C2).
   * GRACEFUL DEGRADATION: if Catalog is down, the list is still returned (ids and dates only)
   * with catalogAvailable: false, instead of failing the whole request with 502.
   */
  private async toView(userId: string, items: WishlistItem[]): Promise<WishlistView> {
    // newest first
    const sorted = [...items].sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());
    const base: WishlistItemView[] = sorted.map((item) => ({ productId: item.productId, addedAt: item.addedAt }));

    if (base.length === 0) return { userId, count: 0, catalogAvailable: true, items: [] };

    try {
      const products = await this.catalog.getProductsBatch(base.map((item) => item.productId));
      const byId = new Map(products.map((p) => [p.id, p]));
      const enriched = base.map((item) => {
        const product = byId.get(item.productId);
        // A product Catalog no longer knows keeps only its id/date; the page shows "no longer available".
        return product
          ? { ...item, name: product.name, price: product.price, image: product.image, isActive: product.isActive }
          : item;
      });
      return { userId, count: enriched.length, catalogAvailable: true, items: enriched };
    } catch (err) {
      this.logger.warn(`Returning wishlist without product details: ${(err as Error)?.message ?? err}`);
      return { userId, count: base.length, catalogAvailable: false, items: base };
    }
  }
}
