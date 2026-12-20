import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { InventoryService } from '../inventory/inventory.service';
import { Stock, StockDocument } from '../inventory/schemas/stock.schema';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { Reservation, ReservationDocument } from './schemas/reservation.schema';

@Injectable()
export class ReservationsService {
  constructor(
    @InjectModel(Reservation.name) private readonly reservations: Model<ReservationDocument>,
    @InjectModel(Stock.name) private readonly stock: Model<StockDocument>,
    private readonly inventory: InventoryService,
  ) {}

  private view(r: ReservationDocument) {
    return { orderId: r.orderId, status: r.status, items: r.items.map((i) => ({ productId: i.productId, quantity: i.quantity })) };
  }

  /**
   * C5 — reserve ALL items or NONE (all-or-nothing), safely under concurrent checkouts.
   * Each item is one ATOMIC conditional update: "add to reserved only if quantity − reserved ≥ qty".
   * MongoDB applies it to the single document atomically, so two buyers can never both get the last unit.
   * If any item fails, the items already reserved are given back (compensation) and 409 is returned.
   */
  async reserve(dto: CreateReservationDto) {
    const existing = await this.reservations.findOne({ orderId: dto.orderId });
    if (existing) return this.view(existing); // idempotent: the same order reserved twice = one reservation

    // Merge duplicate lines of the same product.
    const merged = new Map<string, number>();
    for (const item of dto.items) merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
    const items = [...merged].map(([productId, quantity]) => ({ productId, quantity }));

    const done: typeof items = [];
    for (const item of items) {
      const result = await this.stock.updateOne(
        { productId: item.productId, $expr: { $gte: [{ $subtract: ['$quantity', '$reserved'] }, item.quantity] } },
        { $inc: { reserved: item.quantity, version: 1 } },
      );
      if (result.modifiedCount === 0) {
        for (const d of done) {
          await this.stock.updateOne({ productId: d.productId }, { $inc: { reserved: -d.quantity, version: 1 } });
        }
        await Promise.all(done.map((d) => this.inventory.afterChangeById(d.productId)));
        throw new ConflictException({ message: `Insufficient stock for product ${item.productId}`, productId: item.productId });
      }
      done.push(item);
    }

    let reservation: ReservationDocument;
    try {
      reservation = await this.reservations.create({ orderId: dto.orderId, items, status: 'RESERVED' });
    } catch (err) {
      // 11000 = duplicate orderId: the same order was reserved by a parallel request that saved first.
      // Give back what THIS request took and answer with the winner's reservation (idempotent per orderId).
      if ((err as { code?: number }).code !== 11000) throw err;
      for (const d of done) {
        await this.stock.updateOne({ productId: d.productId }, { $inc: { reserved: -d.quantity, version: 1 } });
      }
      await Promise.all(done.map((d) => this.inventory.afterChangeById(d.productId)));
      const winner = await this.reservations.findOne({ orderId: dto.orderId });
      if (!winner) throw err;
      return this.view(winner);
    }
    await Promise.all(items.map((i) => this.inventory.afterChangeById(i.productId)));
    return this.view(reservation);
  }

  /** C6 — order paid: the reserved units leave the warehouse (quantity and reserved both decrease). Idempotent. */
  async commit(orderId: string) {
    // Atomic status switch: only ONE caller can move RESERVED → COMMITTED.
    const switched = await this.reservations.findOneAndUpdate(
      { orderId, status: 'RESERVED' },
      { $set: { status: 'COMMITTED' } },
      { new: true },
    );
    if (!switched) {
      const current = await this.reservations.findOne({ orderId });
      if (!current) throw new NotFoundException('Reservation not found');
      if (current.status === 'RELEASED') throw new ConflictException('Reservation was already released');
      return this.view(current); // already COMMITTED
    }
    for (const item of switched.items) {
      await this.stock.updateOne(
        { productId: item.productId },
        { $inc: { quantity: -item.quantity, reserved: -item.quantity, version: 1 } },
      );
    }
    await Promise.all(switched.items.map((i) => this.inventory.afterChangeById(i.productId)));
    return this.view(switched);
  }

  /** C7 — payment failed / order cancelled: give the reserved units back. Idempotent. */
  async release(orderId: string) {
    const switched = await this.reservations.findOneAndUpdate(
      { orderId, status: 'RESERVED' },
      { $set: { status: 'RELEASED' } },
      { new: true },
    );
    if (!switched) {
      const current = await this.reservations.findOne({ orderId });
      if (!current) throw new NotFoundException('Reservation not found');
      return this.view(current); // already RELEASED or COMMITTED: nothing to give back
    }
    for (const item of switched.items) {
      await this.stock.updateOne({ productId: item.productId }, { $inc: { reserved: -item.quantity, version: 1 } });
    }
    await Promise.all(switched.items.map((i) => this.inventory.afterChangeById(i.productId)));
    return this.view(switched);
  }
}
