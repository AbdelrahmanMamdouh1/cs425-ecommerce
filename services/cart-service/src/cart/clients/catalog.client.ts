import { BadGatewayException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';

/** Response of Catalog GET /products/:id (contract C1). */
export interface CatalogProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  images: string[];
  categoryId: string;
  isActive: boolean;
}

// Calls Abdelrahman's Catalog service over HTTP (never its database).
// HttpModule is registered with timeout: 5000 in CartModule, so a sleeping service fails after 5 s.
@Injectable()
export class CatalogClient {
  private readonly logger = new Logger(CatalogClient.name);

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  /** Contract C1: GET {CATALOG_SERVICE_URL}/products/:id (public endpoint, no key needed). */
  async getProduct(id: string): Promise<CatalogProduct> {
    const baseUrl = this.config.getOrThrow<string>('CATALOG_SERVICE_URL').replace(/\/+$/, '');
    try {
      const response = await firstValueFrom(
        this.http.get<CatalogProduct>(`${baseUrl}/products/${encodeURIComponent(id)}`),
      );
      return response.data;
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        throw new NotFoundException('Product not found');
      }
      // timeout, connection refused, 5xx ... → 502 with a clear message
      this.logger.warn(`Catalog call failed for product ${id}: ${err?.message ?? err}`);
      throw new BadGatewayException('Catalog service unavailable');
    }
  }
}
