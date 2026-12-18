// Tests for my custom pipes, guards and interceptor (called directly, no HTTP server).
import { BadRequestException, ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { InternalApiKeyGuard } from '../src/shipments/guards/internal-api-key.guard';
import { ROLES_KEY } from '../src/shipments/guards/roles.decorator';
import { RolesGuard } from '../src/shipments/guards/roles.guard';
import { TimingInterceptor } from '../src/shipments/interceptors/timing.interceptor';
import { ShipmentStatusPipe } from '../src/shipments/pipes/shipment-status.pipe';
import { TrackingNumberPipe } from '../src/shipments/pipes/tracking-number.pipe';

/** Minimal ExecutionContext for an HTTP request. */
function httpContext(request: Record<string, unknown>, response: Record<string, unknown> = {}) {
  return {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

describe('ShipmentStatusPipe', () => {
  const pipe = new ShipmentStatusPipe();

  it.each([
    ['in_transit', 'IN_TRANSIT'],
    [' Packed ', 'PACKED'],
    ['DELIVERED', 'DELIVERED'],
  ])('%p → %p', (input, expected) => {
    expect(pipe.transform(input)).toBe(expected);
  });

  it.each([['lost'], [''], [undefined], [42]])('rejects %p with 400', (input) => {
    expect(() => pipe.transform(input)).toThrow(BadRequestException);
  });
});

describe('TrackingNumberPipe', () => {
  const pipe = new TrackingNumberPipe();

  it('uppercases a valid number', () => {
    expect(pipe.transform('trk-20261220-7kq2zd')).toBe('TRK-20261220-7KQ2ZD');
  });

  it.each([['abc'], ['TRK-2026122-7KQ2ZD'], ['TRK-20261220-7KQ2Z'], ['TRK-20261220-7KQ2Z!'], [null]])(
    'rejects %p with 400',
    (input) => {
      expect(() => pipe.transform(input)).toThrow(BadRequestException);
    },
  );
});

describe('InternalApiKeyGuard', () => {
  const guard = new InternalApiKeyGuard({ getOrThrow: () => 'secret-key' } as unknown as ConfigService);
  const withKey = (key?: string) => httpContext({ headers: key === undefined ? {} : { 'x-internal-api-key': key } });

  it('accepts the right key', () => {
    expect(guard.canActivate(withKey('secret-key'))).toBe(true);
  });

  it.each([[undefined], ['wrong-key!'], ['short'], ['']])('rejects %p with 401', (key) => {
    expect(() => guard.canActivate(withKey(key))).toThrow(UnauthorizedException);
  });
});

describe('RolesGuard', () => {
  const reflectorReturning = (roles?: string[]) =>
    ({ getAllAndOverride: (key: string) => (key === ROLES_KEY ? roles : undefined) }) as unknown as Reflector;

  it('allows routes without @Roles', () => {
    expect(new RolesGuard(reflectorReturning(undefined)).canActivate(httpContext({ user: { role: 'customer' } }))).toBe(true);
  });

  it('allows an admin on an @Roles("admin") route', () => {
    expect(new RolesGuard(reflectorReturning(['admin'])).canActivate(httpContext({ user: { role: 'admin' } }))).toBe(true);
  });

  it('forbids a customer on an @Roles("admin") route', () => {
    expect(() => new RolesGuard(reflectorReturning(['admin'])).canActivate(httpContext({ user: { role: 'customer' } }))).toThrow(
      ForbiddenException,
    );
  });
});

describe('TimingInterceptor', () => {
  it('sets the X-Response-Time header', async () => {
    const setHeader = jest.fn();
    const context = httpContext({ method: 'GET', url: '/x' }, { setHeader, headersSent: false });
    const result = await lastValueFrom(new TimingInterceptor().intercept(context, { handle: () => of('body') }));
    expect(result).toBe('body');
    expect(setHeader).toHaveBeenCalledWith('X-Response-Time', expect.stringMatching(/^\d+ms$/));
  });
});
