import { IsIn, IsOptional } from 'class-validator';
import { QueryProductsDto } from './query-products.dto';

export const PRODUCT_STATUSES = ['all', 'active', 'inactive'] as const;
export type ProductStatusFilter = (typeof PRODUCT_STATUSES)[number];

/** Query of GET /products/admin: the public filters + "status" (admins also see soft-deleted products). */
export class AdminQueryProductsDto extends QueryProductsDto {
  @IsOptional()
  @IsIn(PRODUCT_STATUSES)
  status: ProductStatusFilter = 'all';
}
