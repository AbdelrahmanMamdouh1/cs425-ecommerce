import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { WebhookDispatcherService } from '../webhooks/webhook-dispatcher.service';
import { OrderClient } from './clients/order.client';
import { Payment, PaymentDocument, PaymentStatus } from './schemas/payment.schema';

export const PAYMENT_METHODS = [
  {
    code: 'MOCK_CARD',
    name: 'Card (test mode)',
    description: 'Simulated card payment — no real card data is ever entered',
    available: true,
  },
  { code: 'CASH_ON_DELIVERY', name: 'Cash on delivery', description: 'Coming soon', available: false },
];

const PAYABLE_ORDER_STATUSES = ['PENDING_PAYMENT', 'PAYMENT_FAILED'];
export const SIMULATED_FAILURE_REASON = 'Card declined (simulated)';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    private readonly orders: OrderClient,
    private readonly dispatcher: WebhookDispatcherService,
  ) {}

  listMethods() {
    return PAYMENT_METHODS;
  }

  async findById(id: string): Promise<PaymentDocument> {
    const payment = isValidObjectId(id) ? await this.paymentModel.findById(id).exec() : null;
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  // POST /payments — create (or return the existing) payment intent for one of MY orders.
  async create(user: JwtPayload, orderId: string): Promise<{ payment: PaymentDocument; created: boolean }> {
    const order = await this.orders.getOrder(orderId); // C8
    if (order.userId !== user.sub) throw new ForbiddenException('You can only pay for your own orders');
    if (!PAYABLE_ORDER_STATUSES.includes(order.status)) {
      throw new ConflictException('Order is not payable');
    }

    // Idempotent: clicking "Place order" twice must not create two payment intents.
    const existing = await this.paymentModel
      .findOne({ orderId, status: PaymentStatus.PENDING })
      .exec();
    if (existing) return { payment: existing, created: false };

    const payment = await this.paymentModel.create({
      orderId,
      userId: user.sub,
      amount: order.total, // from the server, NEVER from the client
      currency: 'EGP',
      method: 'MOCK_CARD',
      status: PaymentStatus.PENDING,
    });
    return { payment, created: true };
  }

  // POST /payments/:id/confirm — the mock provider decides the outcome, then pushes a webhook.
  async confirm(payment: PaymentDocument, outcome: 'success' | 'failure'): Promise<PaymentDocument> {
    // Atomic PENDING -> final status, so two simultaneous confirms can't both succeed.
    const success = outcome === 'success';
    const updated = await this.paymentModel
      .findOneAndUpdate(
        { _id: payment._id, status: PaymentStatus.PENDING },
        {
          $set: {
            status: success ? PaymentStatus.SUCCEEDED : PaymentStatus.FAILED,
            confirmedAt: new Date(),
            ...(success ? {} : { failureReason: SIMULATED_FAILURE_REASON }),
          },
        },
        { new: true },
      )
      .exec();
    if (!updated) {
      throw new ConflictException(`Payment is not pending (status is ${payment.status})`);
    }

    // Dispatch WITHOUT awaiting delivery: the browser gets its answer immediately,
    // the dispatcher delivers (and retries) the webhook in the background.
    void this.dispatcher.dispatch(success ? 'payment.succeeded' : 'payment.failed', {
      paymentId: updated.id as string,
      orderId: updated.orderId,
      amount: updated.amount,
      currency: updated.currency,
      status: updated.status,
      ...(updated.failureReason ? { failureReason: updated.failureReason } : {}),
    });
    return updated;
  }
}
