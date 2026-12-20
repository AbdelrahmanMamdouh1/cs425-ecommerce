// CUSTOM GUARD — authorization by role. Runs AFTER JwtAuthGuard (which puts the user in request.user).
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtPayload } from '../../common/auth/jwt-payload.interface';
import { ROLES_KEY, Role } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Roles can be declared on the method or on the whole controller; the method wins.
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!required || required.length === 0) return true;

    const user: JwtPayload | undefined = context.switchToHttp().getRequest().user;
    if (!user) throw new UnauthorizedException('Login required');
    if (!required.includes(user.role)) {
      throw new ForbiddenException(`This action requires role: ${required.join(' or ')}`);
    }
    return true;
  }
}
