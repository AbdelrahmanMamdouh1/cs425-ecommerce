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

/** One item of Catalog POST /internal/products/batch (contract C2). */
export interface CatalogBatchProduct {
  id: string;
  name: string;
  price: number;
  image?: string;
  isActive: boolean;
}

// Calls Abdelrahman's Catalog service over HTTP (never its database: database-per-service).
// HttpModule is registered with timeout: 5000 in ReviewsModule, so a sleeping service fails after 5 s.
@Injectable()
export class CatalogClient {
  private readonly logger = new Logger(CatalogClient.name);

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private baseUrl(): string {
    return this.config.getOrThrow<string>('CATALOG_SERVICE_URL').replace(/\/+$/, '');
  }

  /** Contract C1: GET {CATALOG_SERVICE_URL}/products/:id (public endpoint, no key needed). */
  async getProduct(id: string): Promise<CatalogProduct> {
    try {
      const response = await firstValueFrom(
        this.http.get<CatalogProduct>(`${this.baseUrl()}/products/${encodeURIComponent(id)}`),
      );
      return response.data;
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        throw new NotFoundException('Product not found');
      }
      // timeout, connection refused, 5xx ... → 502 with a clear message
      this.logger.warn(`Catalog GET /products/${id} failed: ${(err as Error)?.message ?? err}`);
      throw new BadGatewayException('Catalog service unavailable');
    }
  }

  /**
   * Contract C2: POST {CATALOG_SERVICE_URL}/internal/products/batch {ids} with the internal key.
   * Unknown ids are simply missing from the answer (no error).
   */
  async getProductsBatch(ids: string[]): Promise<CatalogBatchProduct[]> {
    if (ids.length === 0) return []; // nothing to ask: save a network call
    try {
      const response = await firstValueFrom(
        this.http.post<CatalogBatchProduct[]>(
          `${this.baseUrl()}/internal/products/batch`,
          { ids },
          { headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') } },
        ),
      );
      return Array.isArray(response.data) ? response.data : [];
    } catch (err) {
      this.logger.warn(`Catalog POST /internal/products/batch failed: ${(err as Error)?.message ?? err}`);
      throw new BadGatewayException('Catalog service unavailable');
    }
  }
}
