import { Body, Controller, HttpCode, Param, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { InternalApiKeyGuard } from '../common-custom/guards/internal-api-key.guard';
import { LoggingInterceptor } from '../common-custom/interceptors/logging.interceptor';
import { ParseObjectIdPipe } from '../common-custom/pipes/parse-object-id.pipe';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { ReservationsService } from './reservations.service';

/** Service-to-service endpoints for Reham's order-service (contracts C5–C7). Hidden by the gateway. */
@Controller('internal/reservations')
@UseGuards(InternalApiKeyGuard)
@UseInterceptors(LoggingInterceptor)
export class InternalReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  /** C5 → 201 { orderId, status: RESERVED, items } or 409 { message, productId } */
  @Post()
  reserve(@Body() dto: CreateReservationDto) {
    return this.reservations.reserve(dto);
  }

  /** C6 → 200 { orderId, status: COMMITTED } */
  @Post(':orderId/commit')
  @HttpCode(200)
  commit(@Param('orderId', ParseObjectIdPipe) orderId: string) {
    return this.reservations.commit(orderId);
  }

  /** C7 → 200 { orderId, status: RELEASED } */
  @Post(':orderId/release')
  @HttpCode(200)
  release(@Param('orderId', ParseObjectIdPipe) orderId: string) {
    return this.reservations.release(orderId);
  }
}
