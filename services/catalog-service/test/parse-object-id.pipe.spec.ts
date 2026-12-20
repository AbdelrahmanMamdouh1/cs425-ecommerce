import { BadRequestException } from '@nestjs/common';
import { ParseObjectIdPipe } from '../src/shared-in-service/pipes/parse-object-id.pipe';

describe('ParseObjectIdPipe', () => {
  const pipe = new ParseObjectIdPipe();
  it('accepts a 24-hex ObjectId', () => {
    expect(pipe.transform('665e0a1b2c3d4e5f6a7b8c9d')).toBe('665e0a1b2c3d4e5f6a7b8c9d');
  });
  it('rejects anything else', () => {
    expect(() => pipe.transform('abc')).toThrow(BadRequestException);
    expect(() => pipe.transform('zzzzzzzzzzzzzzzzzzzzzzzz')).toThrow(BadRequestException);
  });
});
