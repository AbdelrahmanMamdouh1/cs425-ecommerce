import { IsInt, IsOptional, Min } from 'class-validator';

/** Body of PUT /inventory/:productId (admin). */
export class SetStockDto {
  @IsInt()
  @Min(0)
  quantity: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;
}
