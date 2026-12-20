// CUSTOM PIPE — validates a route parameter is a MongoDB ObjectId before the handler runs.
import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !Types.ObjectId.isValid(value) || !/^[a-f0-9]{24}$/i.test(value)) {
      throw new BadRequestException('Invalid id');
    }
    return value;
  }
}
