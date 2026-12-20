import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { Model } from 'mongoose';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import {
  WEBHOOK_EVENTS,
  WebhookSubscription,
  WebhookSubscriptionDocument,
} from './schemas/webhook-subscription.schema';

@Injectable()
export class WebhookSubscriptionsService implements OnModuleInit {
  private readonly logger = new Logger(WebhookSubscriptionsService.name);

  constructor(
    @InjectModel(WebhookSubscription.name) private readonly subscriptionModel: Model<WebhookSubscription>,
    private readonly config: ConfigService,
  ) {}

  // On start-up: make sure order-service is subscribed (url + secret come from env).
  // Upsert = update if it exists, insert otherwise, so restarts never create duplicates.
  async onModuleInit(): Promise<void> {
    const url = this.config.getOrThrow<string>('ORDER_WEBHOOK_URL');
    await this.subscriptionModel
      .updateOne(
        { url },
        {
          $set: {
            secret: this.config.getOrThrow<string>('PAYMENT_WEBHOOK_SECRET'),
            events: [...WEBHOOK_EVENTS],
            active: true,
            description: 'Order service (seeded from env)',
          },
        },
        { upsert: true },
      )
      .exec();
    this.logger.log(`Webhook subscription ready for ${url}`);
  }

  list(): Promise<WebhookSubscriptionDocument[]> {
    return this.subscriptionModel.find().sort({ createdAt: 1 }).exec();
  }

  // Active subscriptions listening to this event, WITH their secret (needed to sign).
  findActiveFor(event: string): Promise<WebhookSubscriptionDocument[]> {
    return this.subscriptionModel.find({ active: true, events: event }).select('+secret').exec();
  }

  async getSecret(subscriptionId: string): Promise<string | null> {
    const sub = await this.subscriptionModel.findById(subscriptionId).select('+secret').exec();
    return sub?.secret ?? null;
  }

  // The secret is shown only once, at creation (like real providers do).
  async create(dto: CreateSubscriptionDto) {
    const secret = dto.secret ?? randomBytes(24).toString('hex');
    const sub = await this.subscriptionModel.create({
      url: dto.url,
      events: dto.events,
      secret,
      active: true,
      description: dto.description ?? '',
    });
    const { secret: _hidden, ...json } = sub.toJSON() as Record<string, unknown>;
    return { ...json, secret };
  }
}
