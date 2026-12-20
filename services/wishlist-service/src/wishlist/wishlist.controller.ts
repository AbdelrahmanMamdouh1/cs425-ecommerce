import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { AddWishlistItemDto } from './dto/add-wishlist-item.dto';
import { WishlistOwnerGuard } from './guards/wishlist-owner.guard';
import { TimingInterceptor } from './interceptors/timing.interceptor';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';
import { WishlistService } from './wishlist.service';

// Every route needs a logged-in user (JwtAuthGuard on the class); the user id always comes from the token.
// Every parameter route starts with a fixed word (items/, contains/, users/), so no route can shadow another.
@Controller('wishlist')
@UseGuards(JwtAuthGuard)
@UseInterceptors(TimingInterceptor)
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  /** GET /wishlist — my wishlist with product details (CSR page /wishlist). */
  @Get()
  mine(@CurrentUser() user: JwtPayload) {
    return this.wishlist.getForUser(user.sub);
  }

  /** POST /wishlist/items — idempotent, so 200 (not 201) with the updated list. */
  @Post('items')
  @HttpCode(200)
  add(@CurrentUser() user: JwtPayload, @Body() dto: AddWishlistItemDto) {
    return this.wishlist.addItem(user.sub, dto.productId);
  }

  /** DELETE /wishlist/items/:productId — the updated list, or 404 "Product not in wishlist". */
  @Delete('items/:productId')
  remove(@CurrentUser() user: JwtPayload, @Param('productId', ParseObjectIdPipe) productId: string) {
    return this.wishlist.removeItem(user.sub, productId);
  }

  /** GET /wishlist/contains/:productId — {inWishlist} for the heart icon. */
  @Get('contains/:productId')
  contains(@CurrentUser() user: JwtPayload, @Param('productId', ParseObjectIdPipe) productId: string) {
    return this.wishlist.contains(user.sub, productId);
  }

  /** GET /wishlist/users/:userId — own wishlist or, for an admin, anyone's (WishlistOwnerGuard). */
  @Get('users/:userId')
  @UseGuards(WishlistOwnerGuard) // runs after the class-level JwtAuthGuard
  forUser(@Param('userId', ParseObjectIdPipe) userId: string) {
    return this.wishlist.getForUser(userId);
  }
}
