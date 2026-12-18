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
import { Order, OrderDocument } from './schemas/order.schema';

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
