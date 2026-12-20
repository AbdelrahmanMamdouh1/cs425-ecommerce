import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface NotificationInput {
  audience: 'user' | 'admin';
  userId?: string;
  type: 'SHIPMENT_UPDATED';
  title: string;
  message: string;
  link?: string;
}

// Client for Zain's notification-service. Contract C12: POST /internal/notifications.
// FIRE-AND-FORGET: a notification is nice to have, so a failure is logged and ignored.
// It never throws, so a broken notification-service can never break shipping.
@Injectable()
export class NotificationClient {
  private readonly logger = new Logger(NotificationClient.name);

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  async notify(input: NotificationInput): Promise<void> {
    try {
      const url = `${this.config.getOrThrow<string>('NOTIFICATION_SERVICE_URL')}/internal/notifications`;
      await firstValueFrom(
        this.http.post(url, input, {
          headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') },
        }),
      );
    } catch (error) {
      this.logger.warn(`Notification (${input.type}) not sent: ${(error as Error).message}`);
    }
  }
}
