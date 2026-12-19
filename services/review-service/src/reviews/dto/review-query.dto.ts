import { Type } from 'class-transformer';
import { Allow, IsInt, IsOptional, Max, Min } from 'class-validator';

// Query string of GET /reviews/product/:productId?page=1&limit=10&rating=5
export class ReviewQueryDto {
  @IsOptional()
  @Type(() => Number) // query values arrive as strings: "2" → 2
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;

  // Declared only so the global ValidationPipe (forbidNonWhitelisted) does not reject "?rating=".
  // The real check is done by my custom ParseRatingPipe on @Query('rating').
  @Allow()
  rating?: string;
}
