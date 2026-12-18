import { UnauthorizedException } from '@nestjs/common';
import { of, throwError, lastValueFrom } from 'rxjs';
import { InternalApiKeyGuard } from '../src/cart/guards/internal-api-key.guard';
import { TimingInterceptor } from '../src/cart/interceptors/timing.interceptor';
import { ParseQuantityPipe } from '../src/cart/pipes/parse-quantity.pipe';

describe('ParseQuantityPipe', () => {
  const pipe = new ParseQuantityPipe();

  it.each([[1, 1], [20, 20], ['5', 5]])('accepts %p → %p', (input, expected) => {
    expect(pipe.transform(input)).toBe(expected);
  });

  it.each([0, 21, -1, 2.5, 'abc', '', null, undefined, true])('rejects %p with 400', (input) => {
    expect(() => pipe.transform(input)).toThrow('quantity must be an integer between 1 and 20');
  });
});

describe('InternalApiKeyGuard', () => {
  const guard = new InternalApiKeyGuard({ get: () => 'secret-key' } as any);
  const ctx = (headers: Record<string, string>) => ({ switchToHttp: () => ({ getRequest: () => ({ headers }) }) }) as any;

  it('accepts the right key', () => expect(guard.canActivate(ctx({ 'x-internal-api-key': 'secret-key' }))).toBe(true));
  it('rejects a missing key', () => expect(() => guard.canActivate(ctx({}))).toThrow(UnauthorizedException));
  it('rejects a wrong key', () => expect(() => guard.canActivate(ctx({ 'x-internal-api-key': 'nope' }))).toThrow(UnauthorizedException));
});

describe('TimingInterceptor', () => {
  const makeContext = () => {
    const response = { headersSent: false, setHeader: jest.fn() };
    return { response, context: { switchToHttp: () => ({ getResponse: () => response }) } as any };
  };

  it('sets X-Response-Time on success', async () => {
    const { response, context } = makeContext();
    await lastValueFrom(new TimingInterceptor().intercept(context, { handle: () => of('ok') }));
    expect(response.setHeader).toHaveBeenCalledWith('X-Response-Time', expect.stringMatching(/^\d+ms$/));
  });

  it('sets X-Response-Time on errors too', async () => {
    const { response, context } = makeContext();
    await expect(
      lastValueFrom(new TimingInterceptor().intercept(context, { handle: () => throwError(() => new Error('x')) })),
    ).rejects.toThrow('x');
    expect(response.setHeader).toHaveBeenCalled();
  });
});
