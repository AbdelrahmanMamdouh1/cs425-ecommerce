import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

// CUSTOM GUARD — protects /internal/* routes that only other services (order-service) may call.
// Compares the x-internal-api-key header with INTERNAL_API_KEY in constant time
// (timingSafeEqual), so an attacker cannot guess the key from response times.
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const header = context.switchToHttp().getRequest().headers['x-internal-api-key'];
    const expected = this.config.getOrThrow<string>('INTERNAL_API_KEY');

    if (typeof header !== 'string' || !InternalApiKeyGuard.safeEqual(header, expected)) {
      throw new UnauthorizedException('Invalid internal API key');
    }
    return true;
  }

  static safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    // timingSafeEqual throws if the lengths differ → treat that as "not equal".
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }
}
