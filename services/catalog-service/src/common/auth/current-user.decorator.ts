// BASE FILE — do not modify.
// Usage in a controller method: @Get() mine(@CurrentUser() user: JwtPayload) { ... user.sub ... }
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { JwtPayload } from './jwt-payload.interface';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): JwtPayload => context.switchToHttp().getRequest().user,
);
