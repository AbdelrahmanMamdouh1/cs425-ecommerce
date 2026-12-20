import { Body, Controller, Get, HttpCode, Param, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { Response } from 'express';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentOwnerGuard } from './guards/payment-owner.guard';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { PaymentsService } from './payments.service';
import { PaymentDocument } from './schemas/payment.schema';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

// Static routes ("methods") come BEFORE ":id". The admin webhook routes live in
// WebhooksAdminController under "payments/webhooks/..."; they have more path segments than ":id",
// and WebhooksModule is registered first, so they are never captured by GET :id.
@Controller('payments')
@UseInterceptors(LoggingInterceptor)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  // Public — used by the SSG /payment-methods page.
  @Get('methods')
  methods() {
    return this.payments.listMethods();
  }

  // 201 when a new payment is created, 200 when the existing PENDING one is returned.
  @Post()
  @UseGuards(JwtAuthGuard)
  async create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreatePaymentDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { payment, created } = await this.payments.create(user, dto.orderId);
    res.status(created ? 201 : 200);
    return payment;
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, PaymentOwnerGuard)
  findOne(@Param('id', ParseObjectIdPipe) _id: string, @Req() req: { payment: PaymentDocument }) {
    return req.payment;
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, PaymentOwnerGuard)
  confirm(
    @Param('id', ParseObjectIdPipe) _id: string,
    @Body() dto: ConfirmPaymentDto,
    @Req() req: { payment: PaymentDocument },
  ) {
    return this.payments.confirm(req.payment, dto.outcome);
  }
}
