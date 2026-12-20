import { IsInt, IsMongoId, IsString, Length, Max, Min } from 'class-validator';

// Body of POST /reviews. The global ValidationPipe checks it and rejects unknown fields
// (so a client cannot send userId or userName: those come from the JWT).
export class CreateReviewDto {
  @IsMongoId({ message: 'productId must be a valid id' })
  productId!: string;

  @IsInt({ message: 'rating must be an integer between 1 and 5' })
  @Min(1, { message: 'rating must be an integer between 1 and 5' })
  @Max(5, { message: 'rating must be an integer between 1 and 5' })
  rating!: number;

  @IsString()
  @Length(3, 80, { message: 'title must be between 3 and 80 characters' })
  title!: string;

  @IsString()
  @Length(10, 1000, { message: 'comment must be between 10 and 1000 characters' })
  comment!: string;
}
