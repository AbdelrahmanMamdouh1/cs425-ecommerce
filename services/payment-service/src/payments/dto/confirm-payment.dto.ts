import { IsIn } from 'class-validator';

// Body of POST /payments/:id/confirm — the mock provider's two buttons ("Pay" / "Simulate failure").
export class ConfirmPaymentDto {
  @IsIn(['success', 'failure']) outcome: 'success' | 'failure';
}
