/*
 * WebhookSignatureGuard — CUSTOM GUARD that authenticates payment webhooks (C10).
 *
 * Security design:
 *  - Authenticity: payment-service signs every webhook with a shared secret (PAYMENT_WEBHOOK_SECRET):
 *        X-Webhook-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>.<raw body>")>
 *    We recompute the HMAC over the RAW request bytes (req.rawBody, enabled in main.ts). We can't use the
 *    parsed JSON: re-serializing it could change spacing or key order, and the signature would not match.
 *  - Constant-time comparison (crypto.timingSafeEqual): a normal "===" stops at the first different
 *    character, which leaks through response timing how much of a forged signature is correct.
 *  - Replay protection: X-Webhook-Timestamp (Unix seconds) is inside the signed text and must be within
 *    300 s of our clock. A captured request can't be replayed later, and the timestamp can't be changed
 *    without breaking the signature.
 *  - Duplicates inside the 5-minute window (retries) are handled by the eventId check in OrdersService.
 * Any failure -> 401, and the request never reaches the controller.
 */
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

export const WEBHOOK_TOLERANCE_SECONDS = 300;

@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const rawBody: Buffer | undefined = request.rawBody;
    const timestampHeader = request.headers['x-webhook-timestamp'];
    const signatureHeader = request.headers['x-webhook-signature'];

    if (!rawBody || typeof timestampHeader !== 'string' || typeof signatureHeader !== 'string') {
      throw new UnauthorizedException('Missing webhook signature headers');
    }

    const timestamp = Number(timestampHeader);
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(timestamp) || Math.abs(now - timestamp) > WEBHOOK_TOLERANCE_SECONDS) {
      throw new UnauthorizedException('Webhook timestamp is too old or invalid');
    }

    const secret = this.config.getOrThrow<string>('PAYMENT_WEBHOOK_SECRET');
    const expected =
      'sha256=' + createHmac('sha256', secret).update(`${timestampHeader}.`).update(rawBody).digest('hex');

    const a = Buffer.from(signatureHeader);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    return true;
  }
}
