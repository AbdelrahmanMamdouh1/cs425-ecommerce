import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// CUSTOM PIPE: used as @Body('quantity', ParseQuantityPipe) in PATCH /cart/items/:productId.
// Converts the value to a number and accepts only whole numbers from 1 to 20.
@Injectable()
export class ParseQuantityPipe implements PipeTransform<unknown, number> {
  static readonly MIN = 1;
  static readonly MAX = 20;

  transform(value: unknown): number {
    const quantity = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (
      typeof quantity !== 'number' ||
      !Number.isInteger(quantity) ||
      quantity < ParseQuantityPipe.MIN ||
      quantity > ParseQuantityPipe.MAX
    ) {
      throw new BadRequestException('quantity must be an integer between 1 and 20');
    }
    return quantity;
  }
}
