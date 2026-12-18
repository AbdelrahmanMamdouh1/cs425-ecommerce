import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import { WebhookSignatureGuard } from './guards/webhook-signature.guard';
import { OrdersService } from './orders.service';

// C10 — the webhook RECEIVER. Called directly by payment-service (no gateway route, no JWT):
// authentication is the HMAC signature checked by WebhookSignatureGuard.
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly orders: OrdersService) {}

  // 200 {received:true} on success or duplicate; 401 bad signature; 500 if a step failed (Payment retries).
  @Post('payments')
  @HttpCode(200)
  @UseGuards(WebhookSignatureGuard)
  receive(@Body() event: PaymentWebhookDto) {
    return this.orders.handlePaymentEvent(event);
  }
}
