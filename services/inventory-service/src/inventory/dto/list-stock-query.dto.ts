import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

/** Query of GET /inventory (admin): ?lowOnly=true shows only low-stock rows. */
export class ListStockQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  lowOnly: boolean = false;
}
