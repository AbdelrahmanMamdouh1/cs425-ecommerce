import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, isValidObjectId, Model, Types } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { CartClient } from './clients/cart.client';
import { InventoryClient } from './clients/inventory.client';
import { NotificationClient } from './clients/notification.client';
import { ShippingClient } from './clients/shipping.client';
import { canTransition, OrderStatus, PAID_OR_LATER } from './constants/order-status';
import { CreateOrderDto } from './dto/create-order.dto';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import { Order, OrderDocument } from './schemas/order.schema';
import { ProcessedWebhookEvent } from './schemas/processed-webhook-event.schema';

const round2 = (n: number) => Math.round(n * 100) / 100;
export const shortId = (id: string) => String(id).slice(-6).toUpperCase();

export interface TopProduct {
  productId: string;
  name: string;
  unitsSold: number;
  revenue: number;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(ProcessedWebhookEvent.name)
    private readonly processedEventModel: Model<ProcessedWebhookEvent>,
    private readonly cart: CartClient,
    private readonly inventory: InventoryClient,
    private readonly shipping: ShippingClient,
    private readonly notifications: NotificationClient,
  ) {}

  // ───────────── Checkout (POST /orders) ─────────────
  // A SAGA: a sequence of calls to other services with a compensating action.
  // There is no transaction across databases, so if a later step fails we undo the earlier one.
  async checkout(user: JwtPayload, dto: CreateOrderDto): Promise<OrderDocument> {
    // 1. Read the cart (C3).
    const cart = await this.cart.getCart(user.sub);
    if (!cart.items || cart.items.length === 0) {
      throw new BadRequestException('Cart is empty');
    }

    // 2. Shipping fee from Shipping's public method list (C13). The client never sends prices.
    const methods = await this.shipping.getMethods();
    const method = methods.find((m) => m.code === dto.shippingMethod);
    if (!method) throw new BadRequestException(`Unknown shipping method ${dto.shippingMethod}`);

    const items = cart.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
    }));
    const subtotal = round2(items.reduce((sum, i) => sum + i.price * i.quantity, 0));
    const shippingFee = round2(method.price);
    const total = round2(subtotal + shippingFee);

    // 3. Generate the id BEFORE saving so the stock reservation can reference it (C5).
    //    A 409 (not enough stock) propagates to the user; nothing has been saved yet.
    const orderId = new Types.ObjectId();
    await this.inventory.reserve(
      orderId.toHexString(),
      items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    );

    // 4. Save the order. If saving fails -> COMPENSATE: release the reservation (C7), then fail (500).
    let order: OrderDocument;
    try {
      order = await this.orderModel.create({
        _id: orderId,
        userId: user.sub,
        items,
        subtotal,
        shippingFee,
        total,
        status: OrderStatus.PENDING_PAYMENT,
        shippingAddress: dto.shippingAddress,
        shippingMethod: dto.shippingMethod,
        statusHistory: [{ status: OrderStatus.PENDING_PAYMENT, at: new Date(), note: 'Order created' }],
      });
    } catch (error) {
      this.logger.error(`Saving order ${orderId.toHexString()} failed, releasing its stock`);
      await this.inventory
        .release(orderId.toHexString())
        .catch((releaseError: Error) =>
          this.logger.error(`Compensation (release ${orderId.toHexString()}) failed: ${releaseError.message}`),
        );
      throw error;
    }

    // 5. Clear the cart (C4). Not critical: the order is valid anyway, so only log a failure.
    await this.cart
      .clear(user.sub)
      .catch((error: Error) => this.logger.warn(`Clearing the cart of ${user.sub} failed: ${error.message}`));

    // 6. Notify (C12), fire-and-forget (NotificationClient never throws).
    void this.notifications.notify({
      userId: user.sub,
      type: 'ORDER_CREATED',
      title: 'Order placed',
      message: `Your order #${shortId(order.id)} was created. Total: ${total.toFixed(2)} EGP.`,
      link: `/orders/${order.id}`,
    });

    return order;
  }

  // ───────────── Cancel (PATCH /orders/:id/cancel) ─────────────
  // Only unpaid orders. OrderOwnerGuard has already checked owner/admin.
  async cancel(order: OrderDocument, by: JwtPayload): Promise<OrderDocument> {
    if (order.status !== OrderStatus.PENDING_PAYMENT && order.status !== OrderStatus.PAYMENT_FAILED) {
      throw new ConflictException(`Only unpaid orders can be cancelled (status is ${order.status})`);
    }
    // Stock is still reserved only while PENDING_PAYMENT (a failed payment already released it).
    if (order.status === OrderStatus.PENDING_PAYMENT) {
      await this.inventory.release(order.id as string);
    }
    const note = by.role === 'admin' && by.sub !== order.userId ? 'Cancelled by admin' : 'Cancelled by customer';
    const saved = await this.transition(order, OrderStatus.CANCELLED, note);

    void this.notifications.notify({
      userId: order.userId,
      type: 'ORDER_CANCELLED',
      title: 'Order cancelled',
      message: `Your order #${shortId(saved.id)} was cancelled.`,
      link: `/orders/${saved.id}`,
    });
    return saved;
  }

  // ───────────── Payment webhook (C10, POST /webhooks/payments) ─────────────
  // Called only after WebhookSignatureGuard has verified the HMAC signature and timestamp.
  // Idempotent: a duplicate eventId does nothing, and every step can safely run twice
  // (C6/C7/C11 are idempotent on the provider side, the status change is skipped if already done).
  // The event is recorded only AFTER all steps succeeded; if a step throws, we answer 500
  // and payment-service retries later, repeating only what is still missing.
  async handlePaymentEvent(event: PaymentWebhookDto): Promise<{ received: true; duplicate?: true }> {
    if (await this.processedEventModel.exists({ eventId: event.id }).exec()) {
      return { received: true, duplicate: true };
    }

    const order = await this.findById(event.data.orderId);
    if (event.type === 'payment.succeeded') {
      await this.onPaymentSucceeded(order, event);
    } else {
      await this.onPaymentFailed(order, event);
    }

    try {
      await this.processedEventModel.create({ eventId: event.id, type: event.type, receivedAt: new Date() });
    } catch (error) {
      // 11000 = duplicate key: the same event was processed concurrently. Harmless, everything is idempotent.
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    return { received: true };
  }

  private async onPaymentSucceeded(order: OrderDocument, event: PaymentWebhookDto): Promise<void> {
    // 1. PENDING_PAYMENT / PAYMENT_FAILED -> PAID (skipped if already PAID or later).
    if (!PAID_OR_LATER.includes(order.status)) {
      order.paymentId = event.data.paymentId;
      order = await this.transition(order, OrderStatus.PAID, `Payment ${shortId(event.data.paymentId)} received`);
    } else if (!order.paymentId) {
      order.paymentId = event.data.paymentId;
      order = await order.save();
    }

    // 2. Commit the reserved stock (C6).
    try {
      await this.inventory.commit(order.id as string);
    } catch (error) {
      // 409 = the reservation was RELEASED (an earlier payment.failed released it).
      // The customer HAS paid, so the order stays PAID; retrying would never fix this, so we log it
      // for an admin instead of failing the webhook forever.
      if (!(error instanceof ConflictException)) throw error;
      this.logger.error(`Order ${order.id} is paid but its stock reservation was already released: ${error.message}`);
    }

    // 3. Create the shipment once (C11) and remember the tracking number.
    if (!order.shipmentId) {
      const shipment = await this.shipping.createShipment({
        orderId: order.id as string,
        userId: order.userId,
        methodCode: order.shippingMethod,
        address: {
          fullName: order.shippingAddress.fullName,
          line1: order.shippingAddress.line1,
          city: order.shippingAddress.city,
          country: order.shippingAddress.country,
          phone: order.shippingAddress.phone,
        },
      });
      order.shipmentId = shipment.id;
      order.trackingNumber = shipment.trackingNumber;
      order = await order.save();
    }

    // 4. Tell the customer (C12, fire-and-forget).
    void this.notifications.notify({
      userId: order.userId,
      type: 'ORDER_PAID',
      title: 'Payment received',
      message: `Your order #${shortId(order.id)} has been paid.${order.trackingNumber ? ` Tracking: ${order.trackingNumber}.` : ''}`,
      link: `/orders/${order.id}`,
    });
  }

  private async onPaymentFailed(order: OrderDocument, event: PaymentWebhookDto): Promise<void> {
    // A late "failed" event for an order that was meanwhile paid or cancelled changes nothing.
    if (order.status !== OrderStatus.PENDING_PAYMENT && order.status !== OrderStatus.PAYMENT_FAILED) {
      this.logger.warn(`Ignoring payment.failed for order ${order.id} in status ${order.status}`);
      return;
    }
    if (order.status === OrderStatus.PENDING_PAYMENT) {
      const reason = event.data.failureReason ?? 'Payment failed';
      order = await this.transition(order, OrderStatus.PAYMENT_FAILED, reason);
    }
    await this.inventory.release(order.id as string); // C7 (idempotent)

    void this.notifications.notify({
      userId: order.userId,
      type: 'ORDER_PAYMENT_FAILED',
      title: 'Payment failed',
      message: `The payment for order #${shortId(order.id)} failed: ${event.data.failureReason ?? 'unknown reason'}. You can try again.`,
      link: `/orders/${order.id}`,
    });
  }

  // ───────────── Queries ─────────────

  async findById(id: string): Promise<OrderDocument> {
    // An invalid id can't exist in the database: answer 404 instead of a Mongoose CastError (500).
    const order = isValidObjectId(id) ? await this.orderModel.findById(id).exec() : null;
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  // Customers see only their own orders; admins see all orders.
  async listFor(user: JwtPayload, status: OrderStatus | undefined, page: number, limit: number) {
    const filter: FilterQuery<Order> = {};
    if (user.role !== 'admin') filter.userId = user.sub;
    if (status) filter.status = status;

    const [items, total] = await Promise.all([
      this.orderModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.orderModel.countDocuments(filter).exec(),
    ]);
    return { items, total, page, limit };
  }

  // The ONLY place where an order's status changes. Invalid moves -> 409.
  async transition(order: OrderDocument, to: OrderStatus, note: string): Promise<OrderDocument> {
    if (!canTransition(order.status, to)) {
      throw new ConflictException(`Invalid order status transition ${order.status} -> ${to}`);
    }
    order.status = to;
    order.statusHistory.push({ status: to, at: new Date(), note });
    return order.save();
  }

  // Best sellers: only orders that were actually paid count.
  async topProducts(limit: number): Promise<TopProduct[]> {
    return this.orderModel
      .aggregate<TopProduct>([
        { $match: { status: { $in: PAID_OR_LATER } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.productId',
            name: { $first: '$items.name' },
            unitsSold: { $sum: '$items.quantity' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          },
        },
        { $sort: { unitsSold: -1, revenue: -1 } },
        { $limit: limit },
        {
          $project: {
            _id: 0,
            productId: '$_id',
            name: 1,
            unitsSold: 1,
            revenue: { $round: ['$revenue', 2] },
          },
        },
      ])
      .exec();
  }

  // C8 shape, used by payment-service and chat-service.
  toInternalSummary(order: OrderDocument) {
    return {
      id: order.id as string,
      userId: order.userId,
      status: order.status,
      total: order.total,
      items: order.items.map((i) => ({ productId: i.productId, name: i.name, price: i.price, quantity: i.quantity })),
      createdAt: order.createdAt,
    };
  }

  // C9: called by shipping-service when the shipment moves forward.
  async updateStatusFromShipping(id: string, status: OrderStatus, shipmentId?: string) {
    const order = await this.findById(id);
    if (shipmentId && !order.shipmentId) order.shipmentId = shipmentId;
    const note = status === OrderStatus.SHIPPED ? 'Shipment in transit' : 'Shipment delivered';
    const saved = await this.transition(order, status, note);
    return { id: saved.id as string, status: saved.status };
  }
}
