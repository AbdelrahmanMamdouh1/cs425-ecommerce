import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { mapProviderError } from './http-error';

export interface CartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}
export interface Cart {
  userId: string;
  items: CartItem[];
  subtotal: number;
}

// Calls cart-service (Zain): C3 read the cart, C4 clear it.
@Injectable()
export class CartClient {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private url(userId: string): string {
    return `${this.config.getOrThrow<string>('CART_SERVICE_URL')}/internal/cart/${encodeURIComponent(userId)}`;
  }

  private headers() {
    return { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') };
  }

  // C3 — GET /internal/cart/:userId
  async getCart(userId: string): Promise<Cart> {
    try {
      const res = await firstValueFrom(this.http.get<Cart>(this.url(userId), { headers: this.headers() }));
      return res.data;
    } catch (error) {
      throw mapProviderError(error, 'Cart');
    }
  }

  // C4 — DELETE /internal/cart/:userId
  async clear(userId: string): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(this.url(userId), { headers: this.headers() }));
    } catch (error) {
      throw mapProviderError(error, 'Cart');
    }
  }
}
