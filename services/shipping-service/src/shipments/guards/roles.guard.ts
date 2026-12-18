import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtPayload } from '../../common/auth/jwt-payload.interface';
import { Role, ROLES_KEY } from './roles.decorator';

// CUSTOM GUARD — runs AFTER JwtAuthGuard (which puts the token payload in request.user).
// If the route has @Roles(...), the user's role must be one of them, otherwise 403.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Method-level @Roles wins over class-level @Roles.
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true; // route not restricted by role

    const user: JwtPayload | undefined = context.switchToHttp().getRequest().user;
    if (!user || !roles.includes(user.role)) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    return true;
  }
}
