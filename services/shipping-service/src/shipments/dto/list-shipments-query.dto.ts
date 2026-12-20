import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { SHIPMENT_STATUSES, ShipmentStatus } from '../constants/shipment-status';

// Query of GET /shipments?status=&page=&limit=  (admin list)
export class ListShipmentsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(SHIPMENT_STATUSES)
  status?: ShipmentStatus;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit: number = 20;
}
