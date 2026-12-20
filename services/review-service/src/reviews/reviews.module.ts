import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogClient } from './clients/catalog.client';
import { ReviewOwnerGuard } from './guards/review-owner.guard';
import { ReviewEventsService } from './review-events.service';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { Review, ReviewSchema } from './schemas/review.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Review.name, schema: ReviewSchema }]),
    // Calls to Catalog give up after 5 s (a sleeping free-tier service must not hang our requests).
    HttpModule.register({ timeout: 5000 }),
  ],
  controllers: [ReviewsController],
  providers: [ReviewsService, ReviewEventsService, CatalogClient, ReviewOwnerGuard],
})
export class ReviewsModule {}
