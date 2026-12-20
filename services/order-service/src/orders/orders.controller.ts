import { Body, Controller, Get, Patch, Post, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { OrderStatus } from './constants/order-status';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListOrdersQueryDto, TopProductsQueryDto } from './dto/list-orders-query.dto';
import { OrderOwnerGuard } from './guards/order-owner.guard';
import { IdempotencyInterceptor } from './interceptors/idempotency.interceptor';
import { OrdersService } from './orders.service';
import { ParseOrderStatusPipe } from './pipes/parse-order-status.pipe';
import { OrderDocument } from './schemas/order.schema';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  // Checkout. JwtAuthGuard runs first (so the interceptor knows user.sub), then IdempotencyInterceptor.
  @Post()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(IdempotencyInterceptor)
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateOrderDto) {
    return this.orders.checkout(user, dto);
  }

  // Public, declared BEFORE :id so "stats" is not read as an order id. Used by the ISR /best-sellers page.
  @Get('stats/top-products')
  topProducts(@Query() query: TopProductsQueryDto) {
    return this.orders.topProducts(query.limit);
  }

  // Customer: my orders. Admin: all orders. Optional ?status= (validated by the custom pipe).
  @Get()
  @UseGuards(JwtAuthGuard)
  list(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListOrdersQueryDto,
    @Query('status', ParseOrderStatusPipe) status?: OrderStatus,
  ) {
    return this.orders.listFor(user, status, query.page, query.limit);
  }

  // OrderOwnerGuard has already loaded the order and checked owner/admin.
  @Get(':id')
  @UseGuards(JwtAuthGuard, OrderOwnerGuard)
  findOne(@Req() req: { order: OrderDocument }) {
    return req.order;
  }

  @Patch(':id/cancel')
  @UseGuards(JwtAuthGuard, OrderOwnerGuard)
  cancel(@CurrentUser() user: JwtPayload, @Req() req: { order: OrderDocument }) {
    return this.orders.cancel(req.order, user);
  }
}
