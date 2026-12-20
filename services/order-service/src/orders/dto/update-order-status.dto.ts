import { IsIn, IsMongoId, IsOptional } from 'class-validator';
import { OrderStatus } from '../constants/order-status';

// Body of C9 PATCH /internal/orders/:id/status (called by shipping-service).
export class UpdateOrderStatusDto {
  @IsIn([OrderStatus.SHIPPED, OrderStatus.DELIVERED])
  status: OrderStatus.SHIPPED | OrderStatus.DELIVERED;

  @IsOptional() @IsMongoId() shipmentId?: string;
}
