import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { mapProviderError } from './http-error';

export interface ReservationItem {
  productId: string;
  quantity: number;
}

// Calls inventory-service (Abdelrahman): C5 reserve, C6 commit, C7 release.
// All three are idempotent per orderId on the provider side, so retries are safe.
@Injectable()
export class InventoryClient {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private base(): string {
    return `${this.config.getOrThrow<string>('INVENTORY_SERVICE_URL')}/internal/reservations`;
  }

  private headers() {
    return { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') };
  }

  // C5 — 409 (not enough stock) becomes a ConflictException with the provider's message and productId.
  async reserve(orderId: string, items: ReservationItem[]): Promise<void> {
    try {
      await firstValueFrom(this.http.post(this.base(), { orderId, items }, { headers: this.headers() }));
    } catch (error) {
      throw mapProviderError(error, 'Inventory');
    }
  }

  // C6
  async commit(orderId: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.base()}/${encodeURIComponent(orderId)}/commit`, {}, { headers: this.headers() }),
      );
    } catch (error) {
      throw mapProviderError(error, 'Inventory');
    }
  }

  // C7
  async release(orderId: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.base()}/${encodeURIComponent(orderId)}/release`, {}, { headers: this.headers() }),
      );
    } catch (error) {
      throw mapProviderError(error, 'Inventory');
    }
  }
}
