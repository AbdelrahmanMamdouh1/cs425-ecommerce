import { Controller, Delete, Get, HttpCode, HttpStatus, Param, UseGuards, UseInterceptors } from '@nestjs/common';
import { CartService } from './cart.service';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { TimingInterceptor } from './interceptors/timing.interceptor';

// Service-to-service API for Reham's Order service (contracts C3 and C4).
// Called directly with x-internal-api-key, never through the gateway.
@Controller('internal/cart')
@UseGuards(InternalApiKeyGuard)
@UseInterceptors(TimingInterceptor)
export class InternalCartController {
  constructor(private readonly cart: CartService) {}

  // C3: GET /internal/cart/:userId → { userId, items, subtotal }
  @Get(':userId')
  getCart(@Param('userId') userId: string) {
    return this.cart.getForOrder(userId);
  }

  // C4: DELETE /internal/cart/:userId → 204 (after the order is created)
  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async clear(@Param('userId') userId: string): Promise<void> {
    await this.cart.clear(userId);
  }
}
