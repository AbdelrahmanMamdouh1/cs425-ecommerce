import { ExecutionContext, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ReviewOwnerGuard } from '../src/reviews/guards/review-owner.guard';

function contextFor(user: unknown, id = '6662c3d4e5f6a7b8c9d0e1f2'): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => ({ user, params: { id } }) }) } as unknown as ExecutionContext;
}

describe('ReviewOwnerGuard', () => {
  const reviews = { findById: jest.fn().mockResolvedValue({ userId: 'author-1' }) };
  const guard = new ReviewOwnerGuard(reviews as any);

  it('allows the author', async () => {
    await expect(guard.canActivate(contextFor({ sub: 'author-1', role: 'customer' }))).resolves.toBe(true);
    expect(reviews.findById).toHaveBeenCalledWith('6662c3d4e5f6a7b8c9d0e1f2');
  });

  it('allows an admin on any review', async () => {
    await expect(guard.canActivate(contextFor({ sub: 'admin-9', role: 'admin' }))).resolves.toBe(true);
  });

  it('another customer → 403', async () => {
    await expect(guard.canActivate(contextFor({ sub: 'someone-else', role: 'customer' }))).rejects.toThrow(
      new ForbiddenException('You can only delete your own review'),
    );
  });

  it('missing review → 404 (from ReviewsService.findById)', async () => {
    reviews.findById.mockRejectedValueOnce(new NotFoundException('Review not found'));
    await expect(guard.canActivate(contextFor({ sub: 'author-1', role: 'customer' }))).rejects.toThrow(NotFoundException);
  });

  it('no user (JwtAuthGuard not applied) → 401', async () => {
    await expect(guard.canActivate(contextFor(undefined))).rejects.toThrow(UnauthorizedException);
  });
});
