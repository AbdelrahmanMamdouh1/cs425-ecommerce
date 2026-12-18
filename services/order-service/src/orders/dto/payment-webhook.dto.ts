import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export const PAYMENT_EVENTS = ['payment.succeeded', 'payment.failed'] as const;

export class PaymentWebhookDataDto {
  @IsMongoId() paymentId: string;
  @IsMongoId() orderId: string;
  @IsNumber() @Min(0) amount: number;
  @IsString() @IsNotEmpty() currency: string;
  @IsIn(['SUCCEEDED', 'FAILED']) status: 'SUCCEEDED' | 'FAILED';
  @IsOptional() @IsString() failureReason?: string;
}

// Body of C10 POST /webhooks/payments (validated AFTER the signature guard).
export class PaymentWebhookDto {
  @IsString() @IsNotEmpty() id: string; // eventId (UUID) — used for deduplication
  @IsIn(PAYMENT_EVENTS) type: (typeof PAYMENT_EVENTS)[number];
  @IsDateString() createdAt: string;
  @ValidateNested() @Type(() => PaymentWebhookDataDto) data: PaymentWebhookDataDto;
}
