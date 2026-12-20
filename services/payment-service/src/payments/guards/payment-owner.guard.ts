import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { JwtPayload } from '../../common/auth/jwt-payload.interface';
import { PaymentsService } from '../payments.service';

// CUSTOM GUARD (resource ownership). Runs after JwtAuthGuard on /payments/:id routes.
// GET: the owner or an admin. /confirm: ONLY the owner (an admin can't pay for a customer).
// The loaded payment is put on request.payment for the handler.
@Injectable()
export class PaymentOwnerGuard implements CanActivate {
  constructor(private readonly payments: PaymentsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: JwtPayload | undefined = request.user;
    const payment = await this.payments.findById(request.params.id);

    const isOwner = !!user && payment.userId === user.sub;
    const isConfirm = String(request.route?.path ?? request.url).endsWith('/confirm');
    const allowed = isConfirm ? isOwner : isOwner || user?.role === 'admin';
    if (!allowed) {
      throw new ForbiddenException(
        isConfirm ? 'Only the customer who owns this payment can confirm it' : 'You can only access your own payments',
      );
    }
    request.payment = payment;
    return true;
  }
}
