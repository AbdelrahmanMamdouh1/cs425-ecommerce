import { signWebhook } from '../src/webhooks/webhook-signer';

describe('signWebhook', () => {
  it('matches a known HMAC-SHA256 vector (computed independently with openssl)', () => {
    // printf '%s' '1766311200.{"id":"evt_1","type":"payment.succeeded"}' \
    //   | openssl dgst -sha256 -hmac 'test-webhook-secret-0123456789abcdef'
    expect(
      signWebhook('test-webhook-secret-0123456789abcdef', 1766311200, '{"id":"evt_1","type":"payment.succeeded"}'),
    ).toBe('sha256=cf655c7eee15e45dcbeb5b1d01fcc8c9a37607ab4ebc5fd885274e9b783e543b');
  });

  it('changes when the timestamp, body or secret changes', () => {
    const base = signWebhook('secret-aaaaaaaaaaaaaaaa', 1, '{}');
    expect(signWebhook('secret-aaaaaaaaaaaaaaaa', 2, '{}')).not.toBe(base);
    expect(signWebhook('secret-aaaaaaaaaaaaaaaa', 1, '{ }')).not.toBe(base);
    expect(signWebhook('secret-bbbbbbbbbbbbbbbb', 1, '{}')).not.toBe(base);
  });
});
