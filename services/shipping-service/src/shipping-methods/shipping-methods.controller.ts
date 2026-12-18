import { Controller, Get } from '@nestjs/common';
import { ShippingMethodsService } from './shipping-methods.service';

// Public — used by order-service (C13) and by the SSG page /shipping-info.
@Controller('shipping')
export class ShippingMethodsController {
  constructor(private readonly methods: ShippingMethodsService) {}

  // GET /shipping/methods → [{code, name, price, etaDays}, ...]
  @Get('methods')
  findAll() {
    return this.methods.findAll();
  }
}
