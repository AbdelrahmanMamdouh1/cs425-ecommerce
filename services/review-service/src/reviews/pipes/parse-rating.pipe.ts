import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { MAX_RATING, MIN_RATING } from '../constants/review-guidelines';

export interface ParseRatingPipeOptions {
  /** When true, a missing value (undefined or '') is allowed and becomes undefined (= "no filter"). */
  optional?: boolean;
}

// CUSTOM PIPE: turns the ?rating= query value into a number and checks it is an integer from 1 to 5.
// Usage: @Query('rating', new ParseRatingPipe({ optional: true })) rating?: number
// "?rating=7" or "?rating=abc" → 400 before the handler runs.
@Injectable()
export class ParseRatingPipe implements PipeTransform<unknown, number | undefined> {
  constructor(private readonly options: ParseRatingPipeOptions = {}) {}

  transform(value: unknown): number | undefined {
    if (value === undefined || value === null || value === '') {
      if (this.options.optional) return undefined;
      throw new BadRequestException('rating is required');
    }

    const text = String(value).trim();
    const rating = Number(text);
    // /^\d+$/ rejects "4.5", "-1", "1e1" and " " that Number() would otherwise accept
    if (!/^\d+$/.test(text) || !Number.isInteger(rating) || rating < MIN_RATING || rating > MAX_RATING) {
      throw new BadRequestException(`rating must be an integer between ${MIN_RATING} and ${MAX_RATING}`);
    }
    return rating;
  }
}
