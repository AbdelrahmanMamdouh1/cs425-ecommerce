import { BadRequestException } from '@nestjs/common';
import { ParseObjectIdPipe } from '../src/reviews/pipes/parse-object-id.pipe';
import { ParseRatingPipe } from '../src/reviews/pipes/parse-rating.pipe';

describe('ParseRatingPipe', () => {
  const optional = new ParseRatingPipe({ optional: true });
  const required = new ParseRatingPipe();

  it.each(['1', '3', '5', 4])('accepts %p and returns a number', (value) => {
    expect(optional.transform(value)).toBe(Number(value));
  });

  it.each(['0', '6', '7', '-1', '4.5', 'abc', '1e1', ' '])('rejects %p with 400', (value) => {
    expect(() => optional.transform(value)).toThrow(new BadRequestException('rating must be an integer between 1 and 5'));
  });

  it('optional: a missing value means "no filter"', () => {
    expect(optional.transform(undefined)).toBeUndefined();
    expect(optional.transform('')).toBeUndefined();
  });

  it('required: a missing value → 400', () => {
    expect(() => required.transform(undefined)).toThrow(BadRequestException);
  });
});

describe('ParseObjectIdPipe', () => {
  const pipe = new ParseObjectIdPipe();

  it('accepts a 24-hex id', () => {
    expect(pipe.transform('665e0a1b2c3d4e5f6a7b8c9d')).toBe('665e0a1b2c3d4e5f6a7b8c9d');
  });

  it.each(['abc', '123456789012', '665e0a1b2c3d4e5f6a7b8c9z', ''])('rejects %p with 400 "Invalid id"', (value) => {
    expect(() => pipe.transform(value)).toThrow(new BadRequestException('Invalid id'));
  });
});
