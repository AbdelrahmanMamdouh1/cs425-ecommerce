import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtPayload } from '../../common/auth/jwt-payload.interface';

// CUSTOM GUARD for GET /wishlist/users/:userId: a customer may read only their OWN wishlist,
// an admin may read anyone's. Use AFTER JwtAuthGuard (which fills request.user).
@Injectable()
export class WishlistOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user: JwtPayload | undefined = request.user;
    if (!user) throw new UnauthorizedException('Missing bearer token');

    if (request.params.userId === user.sub || user.role === 'admin') return true;
    throw new ForbiddenException('You can only view your own wishlist');
  }
}
