import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { SHIPMENT_STATUSES, ShipmentStatus } from '../constants/shipment-status';

// CUSTOM PIPE — used as @Body('status', ShipmentStatusPipe).
// Accepts "in_transit", " In_Transit " ... → returns ShipmentStatus.IN_TRANSIT. Anything else → 400.
@Injectable()
export class ShipmentStatusPipe implements PipeTransform<unknown, ShipmentStatus> {
  transform(value: unknown): ShipmentStatus {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new BadRequestException('status is required');
    }
    const status = value.trim().toUpperCase() as ShipmentStatus;
    if (!SHIPMENT_STATUSES.includes(status)) {
      throw new BadRequestException(`status must be one of: ${SHIPMENT_STATUSES.join(', ')}`);
    }
    return status;
  }
}
