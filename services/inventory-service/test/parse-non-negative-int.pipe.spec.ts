import { BadRequestException } from '@nestjs/common';
import { ParseNonNegativeIntPipe } from '../src/common-custom/pipes/parse-non-negative-int.pipe';

describe('ParseNonNegativeIntPipe', () => {
  const pipe = new ParseNonNegativeIntPipe();
  it('converts strings and defaults to 0', () => {
    expect(pipe.transform('7')).toBe(7);
    expect(pipe.transform(undefined)).toBe(0);
    expect(pipe.transform('')).toBe(0);
  });
  it('rejects negatives, decimals and text', () => {
    for (const bad of ['-1', '1.5', 'abc']) expect(() => pipe.transform(bad)).toThrow(BadRequestException);
  });
});
