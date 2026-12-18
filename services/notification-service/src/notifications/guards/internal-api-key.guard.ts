import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

// CUSTOM GUARD: only other services (which know INTERNAL_API_KEY) may call /internal/* routes.
// A guard runs BEFORE the handler and decides whether the request may continue.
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

  // timingSafeEqual takes the same time whatever the first wrong character is, so an attacker
  // cannot guess the key from response times. It needs equal lengths, so we check that first.
  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }
}
