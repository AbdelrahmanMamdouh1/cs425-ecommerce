import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

// CUSTOM PIPE: checks that a route parameter is a valid MongoDB ObjectId (24 hex characters)
// before the handler runs, so a bad id gives 400 instead of a database error.
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || value.length !== 24 || !Types.ObjectId.isValid(value)) {
      throw new BadRequestException('Invalid id');
    }
    return value;
  }
}
