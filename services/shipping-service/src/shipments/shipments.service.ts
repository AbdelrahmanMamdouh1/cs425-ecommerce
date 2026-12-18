import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomInt } from 'crypto';
import { isValidObjectId, Model } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { ShippingMethodsService } from '../shipping-methods/shipping-methods.service';
import { NotificationClient } from './clients/notification.client';
import { OrderClient } from './clients/order.client';
import { NEXT_STATUS, ORDER_STATUS_FOR, ShipmentStatus } from './constants/shipment-status';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { ListShipmentsQueryDto } from './dto/list-shipments-query.dto';
import { Shipment, ShipmentDocument } from './schemas/shipment.schema';

const TRACKING_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_TRACKING_ATTEMPTS = 5;

/** MongoDB "duplicate key" error (a unique index was violated). */
function isDuplicateKey(error: unknown): error is { code: number; keyPattern?: Record<string, unknown> } {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}

@Injectable()
export class ShipmentsService {
  constructor(
    @InjectModel(Shipment.name) private readonly shipments: Model<Shipment>,
    private readonly methods: ShippingMethodsService,
    private readonly orderClient: OrderClient,
    private readonly notifications: NotificationClient,
  ) {}

  /** TRK-YYYYMMDD-XXXXXX, e.g. TRK-20261220-7KQ2ZD (6 random uppercase letters/digits). */
  static generateTrackingNumber(date = new Date()): string {
    const ymd = date.toISOString().slice(0, 10).replace(/-/g, ''); // 2026-12-20 → 20261220
    let suffix = '';
    for (let i = 0; i < 6; i++) suffix += TRACKING_CHARS[randomInt(TRACKING_CHARS.length)];
    return `TRK-${ymd}-${suffix}`;
  }

  /** The C11 response body (the contract's fields only). */
  static toC11(s: ShipmentDocument) {
    return {
      id: String(s._id),
      orderId: s.orderId,
      trackingNumber: s.trackingNumber,
      status: s.status,
      methodCode: s.methodCode,
      estimatedDelivery: s.estimatedDelivery,
    };
  }

  /**
   * C11 — create the shipment of a paid order. IDEMPOTENT: if this order already has a shipment
   * (e.g. order-service retried after a webhook was delivered twice) we return it with created=false.
   */
  async createForOrder(dto: CreateShipmentDto): Promise<{ shipment: ShipmentDocument; created: boolean }> {
    const method = await this.methods.findByCode(dto.methodCode);
    if (!method) throw new BadRequestException(`Unknown shipping method: ${dto.methodCode}`);

    const existing = await this.shipments.findOne({ orderId: dto.orderId }).exec();
    if (existing) return { shipment: existing, created: false };

    const now = new Date();
    const estimatedDelivery = new Date(now.getTime() + method.etaDays * 24 * 60 * 60 * 1000);

    // A random tracking number could (very rarely) already exist → try again with a new one.
    for (let attempt = 1; attempt <= MAX_TRACKING_ATTEMPTS; attempt++) {
      try {
        const shipment = await this.shipments.create({
          orderId: dto.orderId,
          userId: dto.userId,
          trackingNumber: ShipmentsService.generateTrackingNumber(now),
          methodCode: method.code,
          address: dto.address,
          status: ShipmentStatus.CREATED,
          events: [{ status: ShipmentStatus.CREATED, note: 'Shipment created', at: now }],
          estimatedDelivery,
        });
        return { shipment, created: true };
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
        if (error.keyPattern?.orderId) {
          // Two identical C11 calls arrived at the same time: the other one won → return its shipment.
          const winner = await this.shipments.findOne({ orderId: dto.orderId }).exec();
          if (winner) return { shipment: winner, created: false };
        }
        // otherwise: duplicate trackingNumber → loop and generate a new one
      }
    }
    throw new InternalServerErrorException('Could not generate a unique tracking number');
  }

  /** Public tracking: never returns the address or the user id. */
  async track(trackingNumber: string) {
    const s = await this.shipments.findOne({ trackingNumber }).exec();
    if (!s) throw new NotFoundException('Shipment not found');
    return {
      trackingNumber: s.trackingNumber,
      status: s.status,
      methodCode: s.methodCode,
      estimatedDelivery: s.estimatedDelivery,
      events: s.events.map(({ status, note, at }) => ({ status, note, at })),
    };
  }

  /** Customer: only my shipments, newest first. */
  mine(user: JwtPayload, query: ListShipmentsQueryDto) {
    return this.paginate({ userId: user.sub, ...(query.status && { status: query.status }) }, query);
  }

  /** Admin: every shipment (optionally filtered by status). */
  list(query: ListShipmentsQueryDto) {
    return this.paginate(query.status ? { status: query.status } : {}, query);
  }

  private async paginate(filter: Record<string, unknown>, { page = 1, limit = 20 }: ListShipmentsQueryDto) {
    const [items, total] = await Promise.all([
      this.shipments.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.shipments.countDocuments(filter).exec(),
    ]);
    return { items, total, page, limit };
  }

  /** One shipment with its address: only its owner or an admin may see it. */
  async findOneFor(user: JwtPayload, id: string): Promise<ShipmentDocument> {
    const shipment = await this.findById(id);
    if (user.role !== 'admin' && shipment.userId !== user.sub) {
      throw new ForbiddenException('This shipment does not belong to you');
    }
    return shipment;
  }

  /**
   * Admin moves the shipment ONE step forward.
   * Order of operations matters:
   *   1. check the transition (409 if not the next step)
   *   2. IN_TRANSIT / DELIVERED → update the order in order-service FIRST (C9);
   *      if that fails we throw 502 and do NOT change the shipment, so both services stay consistent
   *   3. save the new status + timeline event
   *   4. notify the customer (C12, fire-and-forget)
   */
  async updateStatus(id: string, next: ShipmentStatus, note = ''): Promise<ShipmentDocument> {
    const shipment = await this.findById(id);
    const current = shipment.status;

    if (NEXT_STATUS[current] !== next) {
      throw new ConflictException(`Invalid status transition ${current} → ${next}`);
    }

    const orderStatus = ORDER_STATUS_FOR[next];
    if (orderStatus) {
      await this.orderClient.updateStatus(shipment.orderId, orderStatus, String(shipment._id));
    }

    // "status: current" in the filter protects against two admins clicking at the same time.
    const updated = await this.shipments
      .findOneAndUpdate(
        { _id: shipment._id, status: current },
        { $set: { status: next }, $push: { events: { status: next, note: note.trim(), at: new Date() } } },
        { new: true },
      )
      .exec();
    if (!updated) throw new ConflictException('Shipment was changed by someone else, reload and try again');

    // Not awaited on purpose: the admin's request does not wait for notification-service.
    // .catch: even an unexpected rejection must never crash the process (fire-and-forget).
    this.notifications
      .notify({
        audience: 'user',
        userId: updated.userId,
        type: 'SHIPMENT_UPDATED',
        title: 'Shipment update',
        message: `Your shipment ${updated.trackingNumber} is now ${next.replace(/_/g, ' ')}`,
        link: `/track/${updated.trackingNumber}`,
      })
      .catch(() => undefined);

    return updated;
  }

  private async findById(id: string): Promise<ShipmentDocument> {
    // An id that is not a valid ObjectId can never exist → 404 instead of a Mongoose CastError (500).
    const shipment = isValidObjectId(id) ? await this.shipments.findById(id).exec() : null;
    if (!shipment) throw new NotFoundException('Shipment not found');
    return shipment;
  }
}
