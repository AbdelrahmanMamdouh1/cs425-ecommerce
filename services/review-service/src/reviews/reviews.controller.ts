import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  MessageEvent,
  Param,
  Post,
  Query,
  Sse,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewQueryDto } from './dto/review-query.dto';
import { TopRatedQueryDto } from './dto/top-rated-query.dto';
import { ReviewOwnerGuard } from './guards/review-owner.guard';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';
import { ParseRatingPipe } from './pipes/parse-rating.pipe';
import { ReviewEventsService } from './review-events.service';
import { ReviewsService } from './reviews.service';

// Public reads + authenticated writes. Static routes (mine, top-rated, guidelines, stream/...) are declared
// BEFORE the parameter routes, as the team conventions require.
@Controller('reviews')
@UseInterceptors(LoggingInterceptor)
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly reviewEvents: ReviewEventsService,
  ) {}

  /** GET /reviews/mine — the reviews I wrote (SSR page /account/reviews). */
  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: JwtPayload) {
    return this.reviews.mine(user.sub);
  }

  /** GET /reviews/top-rated?limit=10&minReviews=1 — public (ISR page /top-rated). */
  @Get('top-rated')
  topRated(@Query() query: TopRatedQueryDto) {
    return this.reviews.topRated(query.limit, query.minReviews);
  }

  /** GET /reviews/guidelines — public (SSG page /review-guidelines). */
  @Get('guidelines')
  guidelines() {
    return this.reviews.guidelines();
  }

  /**
   * GET /reviews/stream/:productId — REAL-TIME: Server-Sent Events.
   * One long HTTP response (Content-Type: text/event-stream). Nest writes every value of the Observable as
   * "event: review.created\ndata: {...}\n\n" and closes our subscription when the browser disconnects.
   */
  @Sse('stream/:productId')
  stream(@Param('productId', ParseObjectIdPipe) productId: string): Observable<MessageEvent> {
    return this.reviewEvents.stream(productId);
  }

  /** GET /reviews/product/:productId/summary — average, count and star distribution. */
  @Get('product/:productId/summary')
  summary(@Param('productId', ParseObjectIdPipe) productId: string) {
    return this.reviews.summary(productId);
  }

  /** GET /reviews/product/:productId?page=1&limit=10&rating=5 — newest first. */
  @Get('product/:productId')
  listByProduct(
    @Param('productId', ParseObjectIdPipe) productId: string,
    @Query() query: ReviewQueryDto,
    @Query('rating', new ParseRatingPipe({ optional: true })) rating?: number,
  ) {
    return this.reviews.listByProduct(productId, query, rating);
  }

  /** POST /reviews — 201 with the saved review. */
  @Post()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateReviewDto) {
    return this.reviews.create(user, dto);
  }

  /** DELETE /reviews/:id — author or admin only (ReviewOwnerGuard) → 204. */
  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, ReviewOwnerGuard)
  async remove(@Param('id', ParseObjectIdPipe) id: string): Promise<void> {
    await this.reviews.remove(id);
  }
}
