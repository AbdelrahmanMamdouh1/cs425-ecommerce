import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { JwtPayload } from '../../common/auth/jwt-payload.interface';
import { OrdersService } from '../orders.service';

// CUSTOM GUARD (resource ownership). Use after JwtAuthGuard on routes with :id.
// Loads the order (404 if missing), lets the owner or an admin through (else 403),
// and puts the order on request.order so the handler doesn't load it twice.
@Injectable()
export class OrderOwnerGuard implements CanActivate {
  constructor(private readonly orders: OrdersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: JwtPayload | undefined = request.user;
    const order = await this.orders.findById(request.params.id);
    if (!user || (order.userId !== user.sub && user.role !== 'admin')) {
      throw new ForbiddenException('You can only access your own orders');
    }
    request.order = order;
    return true;
  }
}
