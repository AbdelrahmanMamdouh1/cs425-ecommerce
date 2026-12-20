import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { mapProviderError } from './http-error';

export interface ShippingMethod {
  code: string;
  name: string;
  price: number;
  etaDays: number;
}

export interface CreateShipmentRequest {
  orderId: string;
  userId: string;
  methodCode: string;
  address: { fullName: string; line1: string; city: string; country: string; phone: string };
}

export interface Shipment {
  id: string;
  trackingNumber: string;
  status: string;
}

// Calls shipping-service (Retaj): C13 shipping methods (public), C11 create shipment (internal).
@Injectable()
export class ShippingClient {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private base(): string {
    return this.config.getOrThrow<string>('SHIPPING_SERVICE_URL');
  }

  // C13 — GET /shipping/methods (public, no key needed)
  async getMethods(): Promise<ShippingMethod[]> {
    try {
      const res = await firstValueFrom(this.http.get<ShippingMethod[]>(`${this.base()}/shipping/methods`));
      return res.data;
    } catch (error) {
      throw mapProviderError(error, 'Shipping');
    }
  }

  // C11 — POST /internal/shipments (idempotent per orderId on Retaj's side)
  async createShipment(body: CreateShipmentRequest): Promise<Shipment> {
    try {
      const res = await firstValueFrom(
        this.http.post<Shipment>(`${this.base()}/internal/shipments`, body, {
          headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') },
        }),
      );
      return res.data;
    } catch (error) {
      throw mapProviderError(error, 'Shipping');
    }
  }
}
