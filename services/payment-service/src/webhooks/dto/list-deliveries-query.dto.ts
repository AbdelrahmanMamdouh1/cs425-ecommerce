import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { DeliveryStatus } from '../schemas/webhook-delivery.schema';

// Query of GET /payments/webhooks/deliveries?status=&page=&limit=
export class ListDeliveriesQueryDto {
  @IsOptional() @IsIn(Object.values(DeliveryStatus)) status?: DeliveryStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit: number = 20;
}
