import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { NotificationsService } from './notifications.service';

// Service-to-service API (contract C12). Called directly by Order, Shipping, Inventory and Chat —
// never through the gateway (the gateway answers 404 for any /internal/ path).
@Controller('internal/notifications')
@UseGuards(InternalApiKeyGuard)
@UseInterceptors(LoggingInterceptor)
export class InternalNotificationsController {
  constructor(private readonly service: NotificationsService) {}

  // POST /internal/notifications → 201 { id }
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateNotificationDto) {
    return this.service.create(dto);
  }
}
