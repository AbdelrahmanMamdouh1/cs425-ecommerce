import { HttpService } from '@nestjs/axios';
import { BadGatewayException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';

// Client for Reham's order-service. Contract C9: PATCH /internal/orders/:id/status.
@Injectable()
export class OrderClient {
  private readonly logger = new Logger(OrderClient.name);

  constructor(
    private readonly http: HttpService, // HttpModule is registered with timeout: 5000 (5 s)
    private readonly config: ConfigService,
  ) {}

  /** Tells order-service that the order is now SHIPPED or DELIVERED. Throws on any failure. */
  async updateStatus(orderId: string, status: 'SHIPPED' | 'DELIVERED', shipmentId: string): Promise<void> {
    const url = `${this.config.getOrThrow<string>('ORDER_SERVICE_URL')}/internal/orders/${orderId}/status`;
    try {
      await firstValueFrom(
        this.http.patch(
          url,
          { status, shipmentId },
          { headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') } },
        ),
      );
    } catch (error) {
      const err = error as AxiosError<{ message?: string }>;
      const code = err.response?.status;
      const message = err.response?.data?.message ?? err.message;
      this.logger.warn(`C9 ${status} for order ${orderId} failed: ${code ?? ''} ${message}`);
      // The provider's 404/409 keep their meaning; timeouts, 5xx and network errors → 502.
      if (code === 404) throw new NotFoundException(message ?? 'Order not found');
      if (code === 409) throw new ConflictException(message ?? 'Order status conflict');
      throw new BadGatewayException('Order service unavailable');
    }
  }
}
