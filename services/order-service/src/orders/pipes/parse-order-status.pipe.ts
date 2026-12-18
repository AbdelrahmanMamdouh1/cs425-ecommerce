import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { ORDER_STATUSES, OrderStatus } from '../constants/order-status';

// CUSTOM PIPE: GET /orders?status=paid -> OrderStatus.PAID.
// Optional: no value -> undefined (no filter). Unknown value -> 400.
@Injectable()
export class ParseOrderStatusPipe implements PipeTransform<unknown, OrderStatus | undefined> {
  transform(value: unknown): OrderStatus | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    const normalized = String(value).trim().toUpperCase();
    if (!ORDER_STATUSES.includes(normalized)) {
      throw new BadRequestException(`status must be one of: ${ORDER_STATUSES.join(', ')}`);
    }
    return normalized as OrderStatus;
  }
}
