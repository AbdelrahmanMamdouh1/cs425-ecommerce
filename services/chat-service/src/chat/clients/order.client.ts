import { HttpService } from '@nestjs/axios';
import { BadGatewayException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';

// The C8 response fields this service uses.
export interface OrderSummary {
  id: string;
  userId: string;
  status: string;
  total: number;
}

// Client for Reham's order-service. Contract C8: GET /internal/orders/:id.
@Injectable()
export class OrderClient {
  private readonly logger = new Logger(OrderClient.name);

  constructor(
    private readonly http: HttpService, // timeout 5000 ms (ChatModule)
    private readonly config: ConfigService,
  ) {}

  async getOrder(orderId: string): Promise<OrderSummary> {
    const url = `${this.config.getOrThrow<string>('ORDER_SERVICE_URL')}/internal/orders/${orderId}`;
    try {
      const { data } = await firstValueFrom(
        this.http.get<OrderSummary>(url, {
          headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') },
        }),
      );
      return data;
    } catch (error) {
      const err = error as AxiosError;
      if (err.response?.status === 404) throw new NotFoundException('Order not found');
      this.logger.warn(`C8 for order ${orderId} failed: ${err.response?.status ?? ''} ${err.message}`);
      throw new BadGatewayException('Order service unavailable');
    }
  }
}
