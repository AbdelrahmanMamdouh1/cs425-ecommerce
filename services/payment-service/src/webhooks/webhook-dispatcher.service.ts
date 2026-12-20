/*
 * WebhookDispatcherService — the real-time feature (Webhooks, HMAC-signed, with retries).
 *
 * When a payment is confirmed, Payment PUSHES the event to every subscriber (order-service) with an
 * HTTP POST, instead of Order having to poll "is it paid yet?".
 *
 * Reliability design:
 *  - The delivery log: one webhook_deliveries document per (event, subscription) with a unique eventId
 *    (UUID). The receiver uses the eventId to ignore duplicates, so retrying is always safe.
 *  - The confirm endpoint does NOT wait for delivery: dispatch() saves the deliveries and starts the
 *    attempts in the background ("fire and track").
 *  - Each attempt has a 5 s timeout. 2xx -> DELIVERED. Anything else (non-2xx, timeout, ECONNREFUSED)
 *    -> attempts++, lastStatusCode / lastError saved, and a retry is scheduled with exponential back-off:
 *    2 s, 4 s, 8 s ... until WEBHOOK_MAX_ATTEMPTS (default 4), then FAILED.
 *  - nextRetryAt is stored in MongoDB, so after a restart (Render restarts free services) the PENDING
 *    deliveries are resumed in onApplicationBootstrap(). An admin can retry a FAILED delivery manually.
 *
 * Security design:
 *  - The body is serialized ONCE (JSON.stringify) and exactly that string is both signed and sent.
 *  - Headers: X-Webhook-Id, X-Webhook-Event, X-Webhook-Timestamp (Unix seconds) and
 *    X-Webhook-Signature = "sha256=" + HMAC-SHA256(subscription secret, "<timestamp>.<body>").
 *    The timestamp is fresh on every attempt (and signed), so the receiver can reject replays older
 *    than 5 minutes while our legitimate retries are still accepted.
 */
import { HttpService } from '@nestjs/axios';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { AxiosError } from 'axios';
import { randomUUID } from 'crypto';
import { FilterQuery, Model } from 'mongoose';
import { firstValueFrom } from 'rxjs';
import { DeliveryStatus, WebhookDelivery, WebhookDeliveryDocument } from './schemas/webhook-delivery.schema';
import { signWebhook } from './webhook-signer';
import { WebhookSubscriptionsService } from './webhook-subscriptions.service';

export const ATTEMPT_TIMEOUT_MS = 5000;

// Back-off before the next attempt, after `attempts` failed attempts: 2 s, 4 s, 8 s, 16 s ...
export function backoffMs(attempts: number): number {
  return 2 ** attempts * 1000;
}

@Injectable()
export class WebhookDispatcherService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WebhookDispatcherService.name);
  private readonly timers = new Map<string, NodeJS.Timeout>(); // scheduled retries
  private readonly inFlight = new Set<string>(); // never run two attempts of one delivery at once

  constructor(
    @InjectModel(WebhookDelivery.name) private readonly deliveryModel: Model<WebhookDelivery>,
    private readonly subscriptions: WebhookSubscriptionsService,
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private get maxAttempts(): number {
    const value = Number(this.config.get('WEBHOOK_MAX_ATTEMPTS') ?? 4);
    return Number.isInteger(value) && value > 0 ? value : 4;
  }

  // Called by PaymentsService after a confirm. Creates one delivery per subscriber and starts it.
  async dispatch(event: string, data: Record<string, unknown>): Promise<void> {
    try {
      const subs = await this.subscriptions.findActiveFor(event);
      for (const sub of subs) {
        const eventId = randomUUID();
        const delivery = await this.deliveryModel.create({
          eventId,
          event,
          subscriptionId: sub.id as string,
          url: sub.url,
          payload: { id: eventId, type: event, createdAt: new Date().toISOString(), data },
          status: DeliveryStatus.PENDING,
          attempts: 0,
        });
        void this.attempt(delivery.id as string); // not awaited: the payment answer doesn't wait
      }
    } catch (error) {
      this.logger.error(`Dispatching ${event} failed: ${(error as Error).message}`);
    }
  }

  // One delivery attempt: sign, POST, then record the result and maybe schedule a retry.
  async attempt(deliveryId: string): Promise<void> {
    if (this.inFlight.has(deliveryId)) return;
    this.inFlight.add(deliveryId);
    this.clearTimer(deliveryId);
    try {
      const delivery = await this.deliveryModel.findById(deliveryId).exec();
      if (!delivery || delivery.status !== DeliveryStatus.PENDING) return;

      const secret = await this.subscriptions.getSecret(delivery.subscriptionId);
      if (!secret) {
        await this.recordFailure(delivery, undefined, 'Subscription no longer exists');
        return;
      }

      const body = JSON.stringify(delivery.payload); // EXACTLY these bytes are signed and sent
      const timestamp = Math.floor(Date.now() / 1000);
      let statusCode: number | undefined;
      let errorMessage: string | undefined;
      try {
        const res = await firstValueFrom(
          this.http.post(delivery.url, body, {
            timeout: ATTEMPT_TIMEOUT_MS,
            headers: {
              'Content-Type': 'application/json',
              'X-Webhook-Id': delivery.eventId,
              'X-Webhook-Event': delivery.event,
              'X-Webhook-Timestamp': String(timestamp),
              'X-Webhook-Signature': signWebhook(secret, timestamp, body),
            },
            transformRequest: [(d: unknown) => d], // don't let axios re-serialize the signed string
            validateStatus: () => true, // we decide what counts as success
          }),
        );
        statusCode = res.status;
        if (res.status < 200 || res.status >= 300) errorMessage = `HTTP ${res.status}`;
      } catch (error) {
        const axiosError = error as AxiosError;
        errorMessage = axiosError.code ?? axiosError.message ?? 'Request failed'; // e.g. ECONNREFUSED, ECONNABORTED
      }

      if (statusCode !== undefined && !errorMessage) {
        delivery.attempts += 1;
        delivery.status = DeliveryStatus.DELIVERED;
        delivery.lastStatusCode = statusCode;
        delivery.lastError = undefined;
        delivery.nextRetryAt = undefined;
        delivery.deliveredAt = new Date();
        await delivery.save();
        this.logger.log(`Delivered ${delivery.event} ${delivery.eventId} (attempt ${delivery.attempts})`);
      } else {
        await this.recordFailure(delivery, statusCode, errorMessage ?? 'Unknown error');
      }
    } catch (error) {
      this.logger.error(`Attempt for delivery ${deliveryId} crashed: ${(error as Error).message}`);
    } finally {
      this.inFlight.delete(deliveryId);
    }
  }

  private async recordFailure(delivery: WebhookDeliveryDocument, statusCode: number | undefined, error: string) {
    delivery.attempts += 1;
    delivery.lastStatusCode = statusCode;
    delivery.lastError = error;
    if (delivery.attempts < this.maxAttempts) {
      const delay = backoffMs(delivery.attempts);
      delivery.nextRetryAt = new Date(Date.now() + delay);
      await delivery.save();
      this.schedule(delivery.id as string, delay);
      this.logger.warn(
        `Delivery ${delivery.eventId} attempt ${delivery.attempts} failed (${error}); retry in ${delay / 1000}s`,
      );
    } else {
      delivery.status = DeliveryStatus.FAILED;
      delivery.nextRetryAt = undefined;
      await delivery.save();
      this.logger.error(`Delivery ${delivery.eventId} FAILED after ${delivery.attempts} attempts (${error})`);
    }
  }

  private schedule(deliveryId: string, delayMs: number): void {
    this.clearTimer(deliveryId);
    const timer = setTimeout(() => void this.attempt(deliveryId), Math.max(0, delayMs));
    timer.unref?.(); // a pending retry must not keep the process alive on shutdown
    this.timers.set(deliveryId, timer);
  }

  private clearTimer(deliveryId: string): void {
    const timer = this.timers.get(deliveryId);
    if (timer) clearTimeout(timer);
    this.timers.delete(deliveryId);
  }

  // After a (re)start: resume every PENDING delivery. Overdue ones run now, others at their nextRetryAt.
  async onApplicationBootstrap(): Promise<void> {
    const pending = await this.deliveryModel.find({ status: DeliveryStatus.PENDING }).exec();
    for (const d of pending) {
      const delay = d.nextRetryAt ? d.nextRetryAt.getTime() - Date.now() : 0;
      this.schedule(d.id as string, delay);
    }
    if (pending.length > 0) this.logger.log(`Resumed ${pending.length} pending webhook deliveries`);
  }

  onModuleDestroy(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  // ───────────── Admin API ─────────────
  async list(status: DeliveryStatus | undefined, page: number, limit: number) {
    const filter: FilterQuery<WebhookDelivery> = status ? { status } : {};
    const [items, total] = await Promise.all([
      this.deliveryModel
        .find(filter)
        .select('-payload')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.deliveryModel.countDocuments(filter).exec(),
    ]);
    return { items, total, page, limit };
  }

  // Only FAILED deliveries; it gets a fresh set of attempts (same eventId, so the receiver still dedupes).
  async retryManually(id: string): Promise<WebhookDeliveryDocument> {
    const delivery = await this.deliveryModel.findById(id).exec();
    if (!delivery) throw new NotFoundException('Delivery not found');
    if (delivery.status !== DeliveryStatus.FAILED) {
      throw new ConflictException(`Only FAILED deliveries can be retried (status is ${delivery.status})`);
    }
    delivery.status = DeliveryStatus.PENDING;
    delivery.attempts = 0;
    delivery.nextRetryAt = undefined;
    await delivery.save();
    await this.attempt(delivery.id as string); // wait for this first attempt so the admin sees the result
    return (await this.deliveryModel.findById(id).select('-payload').exec()) as WebhookDeliveryDocument;
  }
}
