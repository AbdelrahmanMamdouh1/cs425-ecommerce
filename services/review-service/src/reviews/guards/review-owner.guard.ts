import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtPayload } from '../../common/auth/jwt-payload.interface';
import { ReviewsService } from '../reviews.service';

// CUSTOM GUARD: only the author of a review, or an admin, may delete it.
// Use AFTER JwtAuthGuard (which puts the token payload in request.user):
//   @UseGuards(JwtAuthGuard, ReviewOwnerGuard)
// It loads the review itself, so a missing review gives 404 and a bad id 400 (from ReviewsService.findById).
@Injectable()
export class ReviewOwnerGuard implements CanActivate {
  constructor(private readonly reviews: ReviewsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: JwtPayload | undefined = request.user;
    if (!user) throw new UnauthorizedException('Missing bearer token'); // JwtAuthGuard was not applied first

    const review = await this.reviews.findById(request.params.id);
    if (review.userId === user.sub || user.role === 'admin') return true;

    throw new ForbiddenException('You can only delete your own review');
  }
}
