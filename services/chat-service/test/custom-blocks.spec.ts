// Tests for my custom pipe, guards, interceptor and clients (called directly).
import { HttpService } from '@nestjs/axios';
import { BadGatewayException, BadRequestException, ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { WsException } from '@nestjs/websockets';
import { lastValueFrom, of, throwError } from 'rxjs';
import { NotificationClient } from '../src/chat/clients/notification.client';
import { OrderClient } from '../src/chat/clients/order.client';
import { RolesGuard } from '../src/chat/guards/roles.guard';
import { WsJwtGuard } from '../src/chat/guards/ws-jwt.guard';
import { LoggingInterceptor } from '../src/chat/interceptors/logging.interceptor';
import { HttpSanitizeMessagePipe, SanitizeMessagePipe, sanitizeText } from '../src/chat/pipes/sanitize-message.pipe';

describe('SanitizeMessagePipe', () => {
  const pipe = new SanitizeMessagePipe();

  it('strips HTML: <b>hi</b> → hi', () => {
    expect(pipe.transform({ conversationId: 'c1', text: '<b>hi</b>' })).toEqual({ conversationId: 'c1', text: 'hi' });
  });

  it('trims and collapses whitespace', () => {
    expect(sanitizeText('  hello \n\n   world  ')).toBe('hello world');
  });

  it('works on a plain string too', () => {
    expect(pipe.transform('<i>ok</i>')).toBe('ok');
  });

  it.each([['   '], ['<b></b>'], ['x'.repeat(1001)], [42]])('rejects %p with a WsException', (text) => {
    expect(() => pipe.transform({ conversationId: 'c1', text })).toThrow(WsException);
  });

  it('accepts exactly 1000 characters', () => {
    expect(pipe.transform('x'.repeat(1000))).toHaveLength(1000);
  });

  it('the HTTP variant throws 400 instead', () => {
    expect(() => new HttpSanitizeMessagePipe().transform('   ')).toThrow(BadRequestException);
  });
});

describe('WsJwtGuard', () => {
  const ctx = (data: Record<string, unknown>) =>
    ({ switchToWs: () => ({ getClient: () => ({ data }) }) }) as unknown as ExecutionContext;

  it('allows an authenticated socket', () => {
    expect(new WsJwtGuard().canActivate(ctx({ user: { sub: 'u1' } }))).toBe(true);
  });

  it('rejects a socket without a verified user', () => {
    expect(() => new WsJwtGuard().canActivate(ctx({}))).toThrow(new WsException('Unauthorized'));
  });
});

describe('RolesGuard', () => {
  const ctx = (role: string) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
      getHandler: () => undefined,
      getClass: () => undefined,
    }) as unknown as ExecutionContext;
  const reflector = (roles?: string[]) => ({ getAllAndOverride: () => roles }) as unknown as Reflector;

  it('admin passes @Roles("admin")', () => expect(new RolesGuard(reflector(['admin'])).canActivate(ctx('admin'))).toBe(true));
  it('customer is forbidden', () => expect(() => new RolesGuard(reflector(['admin'])).canActivate(ctx('customer'))).toThrow(ForbiddenException));
  it('no @Roles → allowed', () => expect(new RolesGuard(reflector()).canActivate(ctx('customer'))).toBe(true));
});

describe('LoggingInterceptor', () => {
  it('passes the response through unchanged', async () => {
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ method: 'GET', url: '/chat/topics' }), getResponse: () => ({ statusCode: 200 }) }),
    } as unknown as ExecutionContext;
    await expect(lastValueFrom(new LoggingInterceptor().intercept(context, { handle: () => of([1, 2]) }))).resolves.toEqual([1, 2]);
  });
});

describe('clients', () => {
  const config = {
    getOrThrow: (k: string) => ({ ORDER_SERVICE_URL: 'http://order', NOTIFICATION_SERVICE_URL: 'http://notify', INTERNAL_API_KEY: 'k' })[k],
  } as unknown as ConfigService;
  const fail = (status?: number) => throwError(() => Object.assign(new Error('x'), status ? { response: { status } } : {}));

  it('OrderClient.getOrder calls C8 with the internal key', async () => {
    const http = { get: jest.fn().mockReturnValue(of({ data: { id: 'o1', userId: 'u1', status: 'PAID', total: 5 } })) };
    await expect(new OrderClient(http as unknown as HttpService, config).getOrder('o1')).resolves.toMatchObject({ id: 'o1' });
    expect(http.get).toHaveBeenCalledWith('http://order/internal/orders/o1', { headers: { 'x-internal-api-key': 'k' } });
  });

  it.each([
    [404, NotFoundException],
    [503, BadGatewayException],
    [undefined, BadGatewayException],
  ])('OrderClient maps %p → %p', async (status, exception) => {
    const http = { get: jest.fn().mockReturnValue(fail(status)) };
    await expect(new OrderClient(http as unknown as HttpService, config).getOrder('o1')).rejects.toBeInstanceOf(exception);
  });

  it('NotificationClient never throws', async () => {
    const http = { post: jest.fn().mockReturnValue(fail(500)) };
    await expect(
      new NotificationClient(http as unknown as HttpService, config).notify({
        audience: 'user',
        userId: 'u1',
        type: 'SUPPORT_REPLY',
        title: 'Support replied',
        message: 'm',
      }),
    ).resolves.toBeUndefined();
  });
});
