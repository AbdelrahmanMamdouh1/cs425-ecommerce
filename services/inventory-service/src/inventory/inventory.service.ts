import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CatalogClient } from './clients/catalog.client';
import { NotificationClient } from './clients/notification.client';
import { SetStockDto } from './dto/set-stock.dto';
import { Stock, StockDocument } from './schemas/stock.schema';
import { StockWatchService } from './stock-watch.service';

export interface StockView {
  productId: string;
  quantity: number;
  reserved: number;
  available: number;
  inStock: boolean;
  lowStock: boolean;
  lowStockThreshold: number;
  version: number;
  updatedAt?: Date;
}

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    @InjectModel(Stock.name) private readonly stock: Model<StockDocument>,
    private readonly watch: StockWatchService,
    private readonly catalog: CatalogClient,
    private readonly notifications: NotificationClient,
    private readonly config: ConfigService,
  ) {}

  /** Converts a stock document (or none) into the public view. A product without stock has 0 available. */
  toView(doc: StockDocument | null, productId: string): StockView {
    const quantity = doc?.quantity ?? 0;
    const reserved = doc?.reserved ?? 0;
    const available = Math.max(0, quantity - reserved);
    const threshold = doc?.lowStockThreshold ?? 5;
    return {
      productId,
      quantity,
      reserved,
      available,
      inStock: available > 0,
      lowStock: available > 0 && available <= threshold,
      lowStockThreshold: threshold,
      version: doc?.version ?? 0,
      updatedAt: (doc as any)?.updatedAt,
    };
  }

  async get(productId: string): Promise<StockView> {
    return this.toView(await this.stock.findOne({ productId }), productId);
  }

  /** Admin list, with product names from Catalog in ONE batch call (names are optional if Catalog is down). */
  async listAll(lowOnly: boolean) {
    const serverTime = Date.now();
    const docs = await this.stock.find().sort({ updatedAt: -1 }).limit(500);
    const names = await this.namesFor(docs.map((d) => d.productId));
    let items = docs.map((d) => ({ ...this.toView(d, d.productId), name: names.get(d.productId) ?? null }));
    if (lowOnly) items = items.filter((i) => i.lowStock || !i.inStock);
    return { items, serverTime };
  }

  /** PUT /inventory/:productId — set quantity (and optionally the low-stock threshold). */
  async setStock(productId: string, dto: SetStockDto): Promise<StockView> {
    const found = await this.catalog.batch([productId]);
    if (found.length === 0) throw new NotFoundException('Product not found in catalog');

    const existing = await this.stock.findOne({ productId });
    if (existing && dto.quantity < existing.reserved) {
      throw new ConflictException(`Quantity cannot be lower than reserved units (${existing.reserved})`);
    }
    const set: Partial<Stock> = { quantity: dto.quantity };
    if (dto.lowStockThreshold !== undefined) set.lowStockThreshold = dto.lowStockThreshold;
    const doc = await this.stock.findOneAndUpdate(
      { productId },
      { $set: set, $inc: { version: 1 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    await this.afterChange(doc!, found[0].name);
    return this.toView(doc, productId);
  }

  /** Used by the seed script: create stock only if the product has none yet. */
  async seedIfMissing(productId: string, quantity: number): Promise<boolean> {
    const result = await this.stock.updateOne(
      { productId },
      { $setOnInsert: { quantity, reserved: 0, version: 1 } },
      { upsert: true },
    );
    return result.upsertedCount > 0;
  }

  // ─────────────────────────────── long polling ───────────────────────────────

  /** GET /inventory/:productId/changes?sinceVersion=N — answers when version > N, or after the timeout. */
  async waitForProduct(productId: string, sinceVersion: number, onClose: (cancel: () => void) => void) {
    // Register FIRST, then check: a change that happens between the two steps is never missed.
    const registration = this.watch.register(productId, this.timeoutMs());
    onClose(registration.cancel);
    const current = await this.get(productId);
    if (current.version > sinceVersion) {
      registration.cancel();
      return { changed: true, stock: current };
    }
    const changed = await registration.promise;
    if (!changed) return { changed: false, version: sinceVersion };
    return { changed: true, stock: await this.get(productId) };
  }

  /** GET /inventory/changes?since=<ms> — admin dashboard: every stock row updated after `since`. */
  async waitForAny(since: number, onClose: (cancel: () => void) => void) {
    const registration = this.watch.register(null, this.timeoutMs());
    onClose(registration.cancel);
    const first = await this.changedSince(since);
    if (first.items.length > 0) {
      registration.cancel();
      return { changed: true, ...first };
    }
    const changed = await registration.promise;
    if (!changed) return { changed: false, items: [], serverTime: first.serverTime };
    return { changed: true, ...(await this.changedSince(since)) };
  }

  private async changedSince(since: number) {
    const serverTime = Date.now();
    const docs = await this.stock.find({ updatedAt: { $gt: new Date(since) } }).sort({ updatedAt: 1 }).limit(200);
    return { items: docs.map((d) => this.toView(d, d.productId)), serverTime };
  }

  // ─────────────────────────────── after every change ───────────────────────────────

  /** Re-reads one product's stock and runs afterChange (used by ReservationsService). */
  async afterChangeById(productId: string): Promise<void> {
    const doc = await this.stock.findOne({ productId });
    if (doc) await this.afterChange(doc);
  }

  /**
   * Runs after every stock change:
   * 1) low-stock alert to admins (once per crossing of the threshold, fire-and-forget), and
   * 2) wakes every long-polling request waiting for this product.
   */
  async afterChange(doc: StockDocument, knownName?: string): Promise<void> {
    const view = this.toView(doc, doc.productId);
    const isLow = view.available <= view.lowStockThreshold;
    if (isLow && !doc.lowStockNotified) {
      await this.stock.updateOne({ _id: doc._id }, { $set: { lowStockNotified: true } });
      const name = knownName ?? (await this.namesFor([doc.productId])).get(doc.productId) ?? doc.productId;
      void this.notifications.notify({
        audience: 'admin',
        type: 'LOW_STOCK',
        title: 'Low stock',
        message: `${name}: only ${view.available} left (threshold ${view.lowStockThreshold}).`,
        link: '/admin/inventory',
      });
    } else if (!isLow && doc.lowStockNotified) {
      await this.stock.updateOne({ _id: doc._id }, { $set: { lowStockNotified: false } });
    }
    this.watch.notify(doc.productId);
  }

  private timeoutMs(): number {
    return Number(this.config.get('LONG_POLL_TIMEOUT_MS') ?? 25000);
  }

  private async namesFor(productIds: string[]): Promise<Map<string, string>> {
    try {
      const products = await this.catalog.batch(productIds);
      return new Map(products.map((p) => [p.id, p.name]));
    } catch {
      this.logger.warn('Catalog unavailable — product names omitted');
      return new Map();
    }
  }
}
