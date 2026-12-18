import { IsInt, IsMongoId, Max, Min } from 'class-validator';

// Body of POST /cart/items. The user id is NOT here: it always comes from the JWT.
export class AddCartItemDto {
  @IsMongoId()
  productId: string;

  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;
}
