import { HttpService } from '@nestjs/axios';
import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface CatalogBatchItem {
  id: string;
  name: string;
  price: number;
  image: string | null;
  isActive: boolean;
}

/** Calls the Catalog service (contracts C2 and the public product list). */
@Injectable()
export class CatalogClient {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  private get baseUrl() {
    return this.config.getOrThrow<string>('CATALOG_SERVICE_URL').replace(/\/+$/, '');
  }

  /**
   * C2: POST /internal/products/batch — unknown ids are skipped by Catalog.
   * The contract allows at most 100 ids per call, so longer lists are sent in chunks of 100.
   */
  async batch(ids: string[]): Promise<CatalogBatchItem[]> {
    const results: CatalogBatchItem[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      try {
        const res = await firstValueFrom(
          this.http.post<CatalogBatchItem[]>(
            `${this.baseUrl}/internal/products/batch`,
            { ids: ids.slice(i, i + 100) },
            { headers: { 'x-internal-api-key': this.config.getOrThrow<string>('INTERNAL_API_KEY') } },
          ),
        );
        results.push(...res.data);
      } catch {
        throw new BadGatewayException('Catalog service unavailable');
      }
    }
    return results;
  }

  /** Public product list, used by the seed script. */
  async listProducts(limit = 50): Promise<Array<{ id: string; name: string }>> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/products`, { params: { limit } }));
      return res.data.items;
    } catch {
      throw new BadGatewayException('Catalog service unavailable');
    }
  }
}
