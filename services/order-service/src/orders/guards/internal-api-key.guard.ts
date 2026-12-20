import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

// CUSTOM GUARD (service-to-service): /internal/* routes are only for teammate services,
// which send "x-internal-api-key". Compared in constant time so the key can't be guessed by timing.
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const received = request.headers['x-internal-api-key'];
    const expected = this.config.getOrThrow<string>('INTERNAL_API_KEY');
    if (typeof received !== 'string' || !safeEqual(received, expected)) {
      throw new UnauthorizedException('Invalid internal API key');
    }
    return true;
  }
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  // timingSafeEqual throws on different lengths, so check that first.
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
