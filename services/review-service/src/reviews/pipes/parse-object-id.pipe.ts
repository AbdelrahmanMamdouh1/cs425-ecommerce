import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

/** True for a 24-character hex MongoDB ObjectId (Types.ObjectId.isValid alone also accepts any 12-char string). */
export function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value) && Types.ObjectId.isValid(value);
}

// CUSTOM PIPE: checks that a route parameter (:id, :productId) is a valid MongoDB ObjectId
// before the handler runs, so a bad id gives 400 "Invalid id" instead of a database error.
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isObjectId(value)) {
      throw new BadRequestException('Invalid id');
    }
    return value;
  }
}
