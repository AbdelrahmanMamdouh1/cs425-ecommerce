// CUSTOM PIPE — turns a query value like "7" into the number 7 (missing → 0) and rejects anything that
// is not a whole number ≥ 0. Used for ?sinceVersion= and ?since= on the long-polling endpoints.
import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class ParseNonNegativeIntPipe implements PipeTransform<unknown, number> {
  transform(value: unknown): number {
    if (value === undefined || value === null || value === '') return 0;
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isSafeInteger(n) || n < 0) {
      throw new BadRequestException('Expected a whole number greater than or equal to 0');
    }
    return n;
  }
}
