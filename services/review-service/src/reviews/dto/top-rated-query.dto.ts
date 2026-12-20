import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

// Query string of GET /reviews/top-rated?limit=10&minReviews=1
export class TopRatedQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;

  /** Only products with at least this many reviews are ranked (1 review of 5 stars is not "top"). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minReviews: number = 1;
}
