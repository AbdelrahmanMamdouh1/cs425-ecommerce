import { BadRequestException, ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { WishlistOwnerGuard } from '../src/wishlist/guards/wishlist-owner.guard';
import { TimingInterceptor } from '../src/wishlist/interceptors/timing.interceptor';
import { ParseObjectIdPipe } from '../src/wishlist/pipes/parse-object-id.pipe';

function contextFor(user: unknown, userId: string): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => ({ user, params: { userId } }) }) } as unknown as ExecutionContext;
}

describe('WishlistOwnerGuard', () => {
  const guard = new WishlistOwnerGuard();

  it('allows a user to read their own wishlist', () => {
    expect(guard.canActivate(contextFor({ sub: 'u1', role: 'customer' }, 'u1'))).toBe(true);
  });

  it('allows an admin to read anyone\'s wishlist', () => {
    expect(guard.canActivate(contextFor({ sub: 'admin', role: 'admin' }, 'u1'))).toBe(true);
  });

  it('another customer → 403', () => {
    expect(() => guard.canActivate(contextFor({ sub: 'u2', role: 'customer' }, 'u1'))).toThrow(
      new ForbiddenException('You can only view your own wishlist'),
    );
  });

  it('no user → 401', () => {
    expect(() => guard.canActivate(contextFor(undefined, 'u1'))).toThrow(UnauthorizedException);
  });
});

describe('ParseObjectIdPipe (wishlist-service)', () => {
  const pipe = new ParseObjectIdPipe();

  it('accepts a valid id and rejects others with 400', () => {
    expect(pipe.transform('665e0a1b2c3d4e5f6a7b8c9d')).toBe('665e0a1b2c3d4e5f6a7b8c9d');
    for (const bad of ['abc', '123456789012', 'zzzzzzzzzzzzzzzzzzzzzzzz']) {
      expect(() => pipe.transform(bad)).toThrow(new BadRequestException('Invalid id'));
    }
  });
});

describe('TimingInterceptor', () => {
  function contextWith(response: { setHeader: jest.Mock; headersSent: boolean }): ExecutionContext {
    return { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ExecutionContext;
  }

  it('adds X-Response-Time on success', async () => {
    const response = { setHeader: jest.fn(), headersSent: false };
    await lastValueFrom(new TimingInterceptor().intercept(contextWith(response), { handle: () => of({ ok: true }) }));
    expect(response.setHeader).toHaveBeenCalledWith('X-Response-Time', expect.stringMatching(/^\d+ms$/));
  });

  it('adds X-Response-Time on errors too', async () => {
    const response = { setHeader: jest.fn(), headersSent: false };
    const call = lastValueFrom(
      new TimingInterceptor().intercept(contextWith(response), { handle: () => throwError(() => new Error('boom')) }),
    );
    await expect(call).rejects.toThrow('boom');
    expect(response.setHeader).toHaveBeenCalledWith('X-Response-Time', expect.stringMatching(/^\d+ms$/));
  });
});
