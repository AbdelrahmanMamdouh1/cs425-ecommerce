import { ArrayNotEmpty, IsArray, IsIn, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';
import { WEBHOOK_EVENTS } from '../schemas/webhook-subscription.schema';

// Body of POST /payments/webhooks/subscriptions (admin).
export class CreateSubscriptionDto {
  // require_tld:false so http://localhost:4020/... is accepted during development.
  @IsUrl({ require_tld: false, protocols: ['http', 'https'], require_protocol: true })
  url: string;

  @IsArray() @ArrayNotEmpty() @IsIn(WEBHOOK_EVENTS, { each: true })
  events: string[];

  // Optional: if omitted, a random secret is generated and returned ONCE in the response.
  @IsOptional() @IsString() @MinLength(16) @MaxLength(200)
  secret?: string;

  @IsOptional() @IsString() @MaxLength(200)
  description?: string;
}
