import { BadRequestException, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PaymentOwnerGuard } from '../src/payments/guards/payment-owner.guard';
import { RolesGuard } from '../src/payments/guards/roles.guard';
import { ParseObjectIdPipe } from '../src/payments/pipes/parse-object-id.pipe';

function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

describe('ParseObjectIdPipe', () => {
  const pipe = new ParseObjectIdPipe();
  it('accepts a 24-hex ObjectId', () => {
    expect(pipe.transform('6665f6a7b8c9d0e1f2a3b4c5')).toBe('6665f6a7b8c9d0e1f2a3b4c5');
  });
  it.each(['abc', '6665f6a7b8c9d0e1f2a3b4cz', '123456789012'])('rejects %p with 400', (value) => {
    expect(() => pipe.transform(value)).toThrow(BadRequestException);
  });
});

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector & { getAllAndOverride: jest.Mock };
  const guard = new RolesGuard(reflector);

  it('allows when no roles are required', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(httpContext({ user: { role: 'customer' } }))).toBe(true);
  });
  it('allows an admin on an admin route', () => {
    reflector.getAllAndOverride.mockReturnValue(['admin']);
    expect(guard.canActivate(httpContext({ user: { role: 'admin' } }))).toBe(true);
  });
  it('blocks a customer on an admin route with 403', () => {
    reflector.getAllAndOverride.mockReturnValue(['admin']);
    expect(() => guard.canActivate(httpContext({ user: { role: 'customer' } }))).toThrow(ForbiddenException);
  });
});

describe('PaymentOwnerGuard', () => {
  const payment = { id: 'p1', userId: 'owner' };
  const guard = new PaymentOwnerGuard({ findById: jest.fn().mockResolvedValue(payment) } as never);
  const req = (sub: string, role: string, path: string) => ({
    params: { id: 'p1' },
    user: { sub, role },
    route: { path },
  });

  it('owner can read and confirm', async () => {
    await expect(guard.canActivate(httpContext(req('owner', 'customer', '/payments/:id')))).resolves.toBe(true);
    await expect(guard.canActivate(httpContext(req('owner', 'customer', '/payments/:id/confirm')))).resolves.toBe(true);
  });
  it('admin can read but NOT confirm someone else\'s payment', async () => {
    await expect(guard.canActivate(httpContext(req('admin-1', 'admin', '/payments/:id')))).resolves.toBe(true);
    await expect(guard.canActivate(httpContext(req('admin-1', 'admin', '/payments/:id/confirm')))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it('another customer gets 403', async () => {
    await expect(guard.canActivate(httpContext(req('other', 'customer', '/payments/:id')))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
