import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../payments/guards/roles.decorator';
import { RolesGuard } from '../payments/guards/roles.guard';
import { LoggingInterceptor } from '../payments/interceptors/logging.interceptor';
import { ParseObjectIdPipe } from '../payments/pipes/parse-object-id.pipe';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { ListDeliveriesQueryDto } from './dto/list-deliveries-query.dto';
import { WebhookDispatcherService } from './webhook-dispatcher.service';
import { WebhookSubscriptionsService } from './webhook-subscriptions.service';

// Admin API for the webhook system (the /admin/webhooks page uses it).
// Path "payments/webhooks/..." always has 3+ segments, so it never collides with "payments/:id".
@Controller('payments/webhooks')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@UseInterceptors(LoggingInterceptor)
export class WebhooksAdminController {
  constructor(
    private readonly subscriptions: WebhookSubscriptionsService,
    private readonly dispatcher: WebhookDispatcherService,
  ) {}

  @Get('subscriptions')
  listSubscriptions() {
    return this.subscriptions.list();
  }

  @Post('subscriptions')
  createSubscription(@Body() dto: CreateSubscriptionDto) {
    return this.subscriptions.create(dto);
  }

  @Get('deliveries')
  listDeliveries(@Query() query: ListDeliveriesQueryDto) {
    return this.dispatcher.list(query.status, query.page, query.limit);
  }

  @Post('deliveries/:id/retry')
  @HttpCode(200)
  retry(@Param('id', ParseObjectIdPipe) id: string) {
    return this.dispatcher.retryManually(id);
  }
}
