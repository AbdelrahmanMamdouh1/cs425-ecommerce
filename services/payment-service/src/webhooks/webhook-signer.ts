import { createHmac } from 'crypto';

// Pure function (easy to unit-test against a known vector).
// signature = "sha256=" + hex( HMAC-SHA256( secret, "<timestamp>.<raw body>" ) )
// The timestamp is part of the signed text, so an attacker can't reuse an old signature
// with a new timestamp (replay protection on the receiver side).
export function signWebhook(secret: string, timestamp: number | string, rawBody: string): string {
  const hmac = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return `sha256=${hmac}`;
}
