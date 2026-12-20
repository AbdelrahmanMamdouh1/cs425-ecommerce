import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { OrdersService } from './orders.service';

// Endpoints for teammate services only (the gateway blocks /internal/* from the internet).
@Controller('internal/orders')
@UseGuards(InternalApiKeyGuard)
export class InternalOrdersController {
  constructor(private readonly orders: OrdersService) {}

  // C8 — used by payment-service (amount) and chat-service (order summary).
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.orders.toInternalSummary(await this.orders.findById(id));
  }

  // C9 — used by shipping-service: PAID -> SHIPPED -> DELIVERED.
  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.orders.updateStatusFromShipping(id, dto.status, dto.shipmentId);
  }
}
