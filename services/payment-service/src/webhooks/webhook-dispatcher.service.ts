import { Injectable, Logger } from '@nestjs/common';

// Temporary stub (Prompt 3): the real signed delivery with retries comes in Prompt 4.
@Injectable()
export class WebhookDispatcherService {
  private readonly logger = new Logger(WebhookDispatcherService.name);

  async dispatch(event: string, data: Record<string, unknown>): Promise<void> {
    this.logger.log(`Would dispatch ${event}: ${JSON.stringify(data)}`);
  }
}
