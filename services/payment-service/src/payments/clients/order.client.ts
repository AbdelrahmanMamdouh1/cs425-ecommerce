import { HttpService } from '@nestjs/axios';
import { BadGatewayException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';

export interface OrderSummary {
  id: string;
  userId: string;
  status: string;
  total: number;
  items: Array<{ productId: string; name: string; price: number; quantity: number }>;
  createdAt: string;
}

// Calls order-service: C8 GET /internal/orders/:id (the order's owner, status and total).
@Injectable()
export class OrderClient {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  async getOrder(id: string): Promise<OrderSummary> {
    const url = `${this.config.getOrThrow<string>('ORDER_SERVICE_URL')}/internal/orders/${encodeURIComponent(id)}`;
    try {
      const res = await firstValueFrom(
        this.http.get<OrderSummary>(url, {
          headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') },
        }),
      );
      return res.data;
    } catch (error) {
      const status = (error as AxiosError).response?.status;
      if (status === 404) throw new NotFoundException('Order not found');
      throw new BadGatewayException('Order service unavailable');
    }
  }
}
