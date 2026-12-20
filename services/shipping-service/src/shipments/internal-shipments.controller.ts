import { Body, Controller, HttpStatus, Post, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { TimingInterceptor } from './interceptors/timing.interceptor';
import { ShipmentsService } from './shipments.service';

// Service-to-service endpoints. The gateway blocks every /internal/* path, so only
// other services (order-service) can reach this, and they must send x-internal-api-key.
@Controller('internal/shipments')
@UseGuards(InternalApiKeyGuard)
@UseInterceptors(TimingInterceptor)
export class InternalShipmentsController {
  constructor(private readonly shipments: ShipmentsService) {}

  // C11 — POST /internal/shipments → 201 (new) or 200 (this order already had a shipment)
  @Post()
  async create(@Body() dto: CreateShipmentDto, @Res({ passthrough: true }) res: Response) {
    const { shipment, created } = await this.shipments.createForOrder(dto);
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return ShipmentsService.toC11(shipment);
  }
}
