import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export type NotificationType =
  | 'ORDER_CREATED'
  | 'ORDER_PAID'
  | 'ORDER_PAYMENT_FAILED'
  | 'ORDER_CANCELLED';

export interface NotifyRequest {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

// Calls notification-service (Zain): C12. FIRE-AND-FORGET:
// a broken Notification service must never break checkout, so this method never throws.
@Injectable()
export class NotificationClient {
  private readonly logger = new Logger(NotificationClient.name);

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  async notify(req: NotifyRequest): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(
          `${this.config.getOrThrow<string>('NOTIFICATION_SERVICE_URL')}/internal/notifications`,
          { audience: 'user', ...req },
          { headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') } },
        ),
      );
    } catch (error) {
      this.logger.warn(`Notification ${req.type} for user ${req.userId} failed: ${(error as Error).message}`);
    }
  }
}
