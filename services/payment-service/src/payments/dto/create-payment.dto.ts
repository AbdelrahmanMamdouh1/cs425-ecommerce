import { IsMongoId } from 'class-validator';

// Body of POST /payments. Only the order id: the amount is read from Order (C8).
// A client-sent "amount" is rejected by the global ValidationPipe (forbidNonWhitelisted).
export class CreatePaymentDto {
  @IsMongoId() orderId: string;
}
