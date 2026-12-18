import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, isValidObjectId, Model } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { canTransition, OrderStatus, PAID_OR_LATER } from './constants/order-status';
import { Order, OrderDocument } from './schemas/order.schema';

export interface TopProduct {
  productId: string;
  name: string;
  unitsSold: number;
  revenue: number;
}

@Injectable()
export class OrdersService {
  constructor(@InjectModel(Order.name) private readonly orderModel: Model<Order>) {}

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
