import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { PopularQueryDto } from './dto/popular-query.dto';
import { TimingInterceptor } from './interceptors/timing.interceptor';
import { ParseQuantityPipe } from './pipes/parse-quantity.pipe';

// Public API used by the frontend through the gateway (/api/cart/...).
@Controller('cart')
@UseInterceptors(TimingInterceptor)
export class CartController {
  constructor(private readonly cart: CartService) {}

  // GET /cart/stats/popular?limit=10 — public (no login), used by the ISR page /trending.
  @Get('stats/popular')
  popular(@Query() query: PopularQueryDto) {
    return this.cart.popular(query.limit);
  }

  // Everything below needs a login. The user id ALWAYS comes from the token (user.sub).

  @Get()
  @UseGuards(JwtAuthGuard)
  getCart(@CurrentUser() user: JwtPayload) {
    return this.cart.getCart(user.sub);
  }

  // POST /cart/items { productId, quantity } → 201 with the updated cart
  @Post('items')
  @UseGuards(JwtAuthGuard)
  addItem(@CurrentUser() user: JwtPayload, @Body() dto: AddCartItemDto) {
    return this.cart.addItem(user.sub, dto);
  }

  // PATCH /cart/items/:productId { quantity } — ParseQuantityPipe validates the quantity (400 otherwise).
  @Patch('items/:productId')
  @UseGuards(JwtAuthGuard)
  updateQuantity(
    @CurrentUser() user: JwtPayload,
    @Param('productId') productId: string,
    @Body('quantity', ParseQuantityPipe) quantity: number,
  ) {
    return this.cart.updateQuantity(user.sub, productId, quantity);
  }

  @Delete('items/:productId')
  @UseGuards(JwtAuthGuard)
  removeItem(@CurrentUser() user: JwtPayload, @Param('productId') productId: string) {
    return this.cart.removeItem(user.sub, productId);
  }

  // DELETE /cart → 204 No Content
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async clear(@CurrentUser() user: JwtPayload): Promise<void> {
    await this.cart.clear(user.sub);
  }
}
