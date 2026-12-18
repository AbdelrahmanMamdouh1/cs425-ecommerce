import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { OrderStatus } from './constants/order-status';
import { ListOrdersQueryDto, TopProductsQueryDto } from './dto/list-orders-query.dto';
import { OrderOwnerGuard } from './guards/order-owner.guard';
import { OrdersService } from './orders.service';
import { ParseOrderStatusPipe } from './pipes/parse-order-status.pipe';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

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
  findOne(@Req() req: { order: unknown }) {
    return req.order;
  }
}
