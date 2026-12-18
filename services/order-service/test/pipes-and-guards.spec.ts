import { BadRequestException, ExecutionContext, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom, of } from 'rxjs';
import { OrderStatus } from '../src/orders/constants/order-status';
import { InternalApiKeyGuard } from '../src/orders/guards/internal-api-key.guard';
import { OrderOwnerGuard } from '../src/orders/guards/order-owner.guard';
import { IdempotencyInterceptor } from '../src/orders/interceptors/idempotency.interceptor';
import { ParseOrderStatusPipe } from '../src/orders/pipes/parse-order-status.pipe';

export function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
}

describe('ParseOrderStatusPipe', () => {
  const pipe = new ParseOrderStatusPipe();

  it('returns undefined when no status is given', () => {
    expect(pipe.transform(undefined)).toBeUndefined();
    expect(pipe.transform('')).toBeUndefined();
  });

  it('uppercases a valid status', () => {
    expect(pipe.transform('paid')).toBe(OrderStatus.PAID);
    expect(pipe.transform(' pending_payment ')).toBe(OrderStatus.PENDING_PAYMENT);
  });

  it('rejects an unknown status with 400', () => {
    expect(() => pipe.transform('LOST')).toThrow(BadRequestException);
  });
});

describe('InternalApiKeyGuard', () => {
  const guard = new InternalApiKeyGuard({ getOrThrow: () => 'internal-key-123' } as unknown as ConfigService);

  it('accepts the right key', () => {
    expect(guard.canActivate(httpContext({ headers: { 'x-internal-api-key': 'internal-key-123' } }))).toBe(true);
  });

  it.each([[undefined], ['wrong'], ['internal-key-1234']])('rejects key %p with 401', (key) => {
    expect(() => guard.canActivate(httpContext({ headers: { 'x-internal-api-key': key } }))).toThrow(
      UnauthorizedException,
    );
  });
});

describe('OrderOwnerGuard', () => {
  const order = { id: 'o1', userId: 'owner' };
  const orders = { findById: jest.fn().mockResolvedValue(order) };
  const guard = new OrderOwnerGuard(orders as never);

  it('lets the owner in and attaches the order', async () => {
    const req: Record<string, unknown> = { params: { id: 'o1' }, user: { sub: 'owner', role: 'customer' } };
    await expect(guard.canActivate(httpContext(req))).resolves.toBe(true);
    expect(req.order).toBe(order);
  });

  it('lets an admin in', async () => {
    const req = { params: { id: 'o1' }, user: { sub: 'someone', role: 'admin' } };
    await expect(guard.canActivate(httpContext(req))).resolves.toBe(true);
  });

  it('blocks another customer with 403', async () => {
    const req = { params: { id: 'o1' }, user: { sub: 'other', role: 'customer' } };
    await expect(guard.canActivate(httpContext(req))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('passes on 404 for a missing order', async () => {
    orders.findById.mockRejectedValueOnce(new NotFoundException('Order not found'));
    const req = { params: { id: 'x' }, user: { sub: 'owner', role: 'customer' } };
    await expect(guard.canActivate(httpContext(req))).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('IdempotencyInterceptor', () => {
  it('runs the handler once for the same user + key and returns the cached body', async () => {
    const interceptor = new IdempotencyInterceptor();
    const handler = { handle: jest.fn(() => of({ id: 'order-1' })) };
    const req = { headers: { 'idempotency-key': 'k1' }, user: { sub: 'u1' } };

    const first = await lastValueFrom(interceptor.intercept(httpContext(req), handler));
    const second = await lastValueFrom(interceptor.intercept(httpContext(req), handler));

    expect(first).toEqual({ id: 'order-1' });
    expect(second).toEqual({ id: 'order-1' });
    expect(handler.handle).toHaveBeenCalledTimes(1);
  });

  it('does not share keys between users and does nothing without the header', async () => {
    const interceptor = new IdempotencyInterceptor();
    const handler = { handle: jest.fn(() => of({ ok: true })) };
    await lastValueFrom(interceptor.intercept(httpContext({ headers: { 'idempotency-key': 'k' }, user: { sub: 'a' } }), handler));
    await lastValueFrom(interceptor.intercept(httpContext({ headers: { 'idempotency-key': 'k' }, user: { sub: 'b' } }), handler));
    await lastValueFrom(interceptor.intercept(httpContext({ headers: {}, user: { sub: 'a' } }), handler));
    await lastValueFrom(interceptor.intercept(httpContext({ headers: {}, user: { sub: 'a' } }), handler));
    expect(handler.handle).toHaveBeenCalledTimes(4);
  });
});
