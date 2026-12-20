import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { WebhookSignatureGuard } from '../src/orders/guards/webhook-signature.guard';

const SECRET = 'test-webhook-secret-0123456789abcdef';
const BODY = '{"id":"evt_1","type":"payment.succeeded"}';

function sign(timestamp: number, body = BODY, secret = SECRET) {
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

function context(headers: Record<string, string | undefined>, body = BODY): ExecutionContext {
  const request = { rawBody: Buffer.from(body), headers };
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

describe('WebhookSignatureGuard', () => {
  const guard = new WebhookSignatureGuard({ getOrThrow: () => SECRET } as unknown as ConfigService);
  const now = () => Math.floor(Date.now() / 1000);

  it('accepts a valid signature with a fresh timestamp', () => {
    const ts = now();
    expect(
      guard.canActivate(context({ 'x-webhook-timestamp': String(ts), 'x-webhook-signature': sign(ts) })),
    ).toBe(true);
  });

  it('matches the known test vector used by payment-service', () => {
    // Same vector as payment-service/test/webhook-signer.spec.ts (computed with openssl).
    expect(sign(1766311200)).toBe('sha256=cf655c7eee15e45dcbeb5b1d01fcc8c9a37607ab4ebc5fd885274e9b783e543b');
  });

  it('rejects a wrong signature with 401', () => {
    const ts = now();
    expect(() =>
      guard.canActivate(context({ 'x-webhook-timestamp': String(ts), 'x-webhook-signature': sign(ts, BODY, 'other-secret') })),
    ).toThrow(UnauthorizedException);
  });

  it('rejects a body that was changed after signing (raw bytes are compared)', () => {
    const ts = now();
    const tampered = BODY.replace('succeeded', 'failed');
    expect(() =>
      guard.canActivate(context({ 'x-webhook-timestamp': String(ts), 'x-webhook-signature': sign(ts) }, tampered)),
    ).toThrow(UnauthorizedException);
  });

  it('rejects a timestamp older than 5 minutes with 401 (replay)', () => {
    const old = now() - 301;
    expect(() =>
      guard.canActivate(context({ 'x-webhook-timestamp': String(old), 'x-webhook-signature': sign(old) })),
    ).toThrow(UnauthorizedException);
  });

  it('rejects missing headers with 401', () => {
    expect(() => guard.canActivate(context({}))).toThrow(UnauthorizedException);
  });
});
