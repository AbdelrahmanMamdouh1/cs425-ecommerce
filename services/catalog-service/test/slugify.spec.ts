import { slugify } from '../src/shared-in-service/utils/slugify';

describe('slugify', () => {
  it('makes URL-friendly slugs', () => {
    expect(slugify('Blue T-Shirt')).toBe('blue-t-shirt');
    expect(slugify('  Café Crème 30W!! ')).toBe('cafe-creme-30w');
  });
  it('never returns an empty slug', () => {
    expect(slugify('!!!')).toBe('item');
  });
});
