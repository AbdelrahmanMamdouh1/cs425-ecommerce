/** "Blue T-Shirt!" → "blue-t-shirt" (lowercase ASCII words joined by hyphens). */
export function slugify(text: string): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // remove accents
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-') // anything else becomes a hyphen
    .replace(/^-+|-+$/g, ''); // no leading/trailing hyphens
  return slug || 'item';
}
