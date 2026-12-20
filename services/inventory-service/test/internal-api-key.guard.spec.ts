import { UnauthorizedException } from '@nestjs/common';
import { InternalApiKeyGuard } from '../src/common-custom/guards/internal-api-key.guard';

describe('InternalApiKeyGuard', () => {
  // The guard reads the key with getOrThrow (a missing key must crash at start-up, not accept requests).
  const config: any = { getOrThrow: () => 'secret-key' };
  const guard = new InternalApiKeyGuard(config);
  const ctx = (key?: string): any => ({
    switchToHttp: () => ({ getRequest: () => ({ headers: key ? { 'x-internal-api-key': key } : {} }) }),
  });
  it('accepts the right key', () => expect(guard.canActivate(ctx('secret-key'))).toBe(true));
  it('rejects a wrong or missing key', () => {
    expect(() => guard.canActivate(ctx('nope'))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(ctx())).toThrow(UnauthorizedException);
  });
});
