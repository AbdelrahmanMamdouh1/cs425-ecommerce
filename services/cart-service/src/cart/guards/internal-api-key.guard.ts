import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

// CUSTOM GUARD: /internal/cart/* is only for the Order service, which sends the shared secret
// in the header x-internal-api-key. Anything else → 401.
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const sent = request.headers['x-internal-api-key'];
    const expected = this.config.get<string>('INTERNAL_API_KEY');

    if (typeof sent !== 'string' || !expected || !this.safeEqual(sent, expected)) {
      throw new UnauthorizedException('Invalid internal API key');
    }
    return true;
  }

  // Constant-time comparison (no timing attack). timingSafeEqual needs equal lengths.
  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
  }
}
