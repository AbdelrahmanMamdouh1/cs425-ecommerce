import { Type } from 'class-transformer';
import { IsMongoId, IsNotEmpty, IsString, ValidateNested } from 'class-validator';
import { AddressDto } from './address.dto';

// Body of C11 POST /internal/shipments (sent by order-service).
export class CreateShipmentDto {
  @IsMongoId() orderId: string;
  @IsString() @IsNotEmpty() userId: string;
  // Checked against the shipping_methods collection in the service (unknown code → 400),
  // so new methods can be added to the database without changing this DTO.
  @IsString() @IsNotEmpty() methodCode: string;
  @ValidateNested() @Type(() => AddressDto) address: AddressDto;
}
