import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface NotificationInput {
  audience: 'user' | 'admin';
  userId?: string;
  type: string;
  title: string;
  message: string;
  link?: string;
}

/** Calls Notification (Zain, contract C12). Fire-and-forget: a failure is logged and never breaks inventory. */
@Injectable()
export class NotificationClient {
  private readonly logger = new Logger(NotificationClient.name);

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  async notify(input: NotificationInput): Promise<void> {
    try {
      const url = `${this.config.getOrThrow<string>('NOTIFICATION_SERVICE_URL').replace(/\/+$/, '')}/internal/notifications`;
      await firstValueFrom(
        this.http.post(url, input, { headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') } }),
      );
    } catch (err) {
      this.logger.warn(`Notification not sent (${(err as Error).message}) — continuing`);
    }
  }
}
