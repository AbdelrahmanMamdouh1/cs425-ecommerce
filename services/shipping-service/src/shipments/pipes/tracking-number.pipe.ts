import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

export const TRACKING_NUMBER_REGEX = /^TRK-\d{8}-[A-Z0-9]{6}$/;

// CUSTOM PIPE — used on the :trackingNumber route parameter.
// "trk-20261220-7kq2zd" → "TRK-20261220-7KQ2ZD". A wrong format → 400 (before touching the database).
@Injectable()
export class TrackingNumberPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    const trackingNumber = typeof value === 'string' ? value.trim().toUpperCase() : '';
    if (!TRACKING_NUMBER_REGEX.test(trackingNumber)) {
      throw new BadRequestException('Invalid tracking number (expected TRK-YYYYMMDD-XXXXXX)');
    }
    return trackingNumber;
  }
}
