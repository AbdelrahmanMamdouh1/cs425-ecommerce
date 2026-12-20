import { UnauthorizedException } from '@nestjs/common';
import { InternalApiKeyGuard } from '../src/notifications/guards/internal-api-key.guard';
import { ParseObjectIdPipe } from '../src/notifications/pipes/parse-object-id.pipe';

function contextWithHeaders(headers: Record<string, string>) {
  return { switchToHttp: () => ({ getRequest: () => ({ headers }) }) } as any;
}

describe('InternalApiKeyGuard', () => {
  const guard = new InternalApiKeyGuard({ get: () => 'secret-key' } as any);

  it('lets the request through with the right key', () => {
    expect(guard.canActivate(contextWithHeaders({ 'x-internal-api-key': 'secret-key' }))).toBe(true);
  });
  it('rejects a missing key', () => {
    expect(() => guard.canActivate(contextWithHeaders({}))).toThrow(UnauthorizedException);
  });
  it('rejects a wrong key of the same length', () => {
    expect(() => guard.canActivate(contextWithHeaders({ 'x-internal-api-key': 'secret-kez' }))).toThrow(UnauthorizedException);
  });
  it('rejects a wrong key of a different length', () => {
    expect(() => guard.canActivate(contextWithHeaders({ 'x-internal-api-key': 'short' }))).toThrow(UnauthorizedException);
  });
});

describe('ParseObjectIdPipe', () => {
  const pipe = new ParseObjectIdPipe();
  it('accepts a valid ObjectId', () => {
    expect(pipe.transform('6661b2c3d4e5f6a7b8c9d0e1')).toBe('6661b2c3d4e5f6a7b8c9d0e1');
  });
  it.each(['abc', 'read-all', '6661b2c3d4e5f6a7b8c9d0eZ', 'abcdefghijkl'])('rejects "%s" with 400', (value) => {
    expect(() => pipe.transform(value)).toThrow('Invalid id');
  });
});
