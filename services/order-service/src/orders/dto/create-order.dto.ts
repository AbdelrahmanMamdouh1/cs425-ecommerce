import { Type } from 'class-transformer';
import { IsIn, ValidateNested } from 'class-validator';
import { AddressDto } from './address.dto';

export const SHIPPING_METHODS = ['STANDARD', 'EXPRESS', 'PICKUP'] as const;

// Body of POST /orders. Items and prices are NOT sent by the client: they come from the cart (C3).
export class CreateOrderDto {
  @IsIn(SHIPPING_METHODS) shippingMethod: (typeof SHIPPING_METHODS)[number];

  @ValidateNested() @Type(() => AddressDto) shippingAddress: AddressDto;
}
