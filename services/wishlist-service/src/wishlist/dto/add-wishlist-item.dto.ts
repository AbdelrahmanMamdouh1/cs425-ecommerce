import { IsMongoId } from 'class-validator';

// Body of POST /wishlist/items. The owner always comes from the JWT, never from the body.
export class AddWishlistItemDto {
  @IsMongoId({ message: 'productId must be a valid id' })
  productId!: string;
}
