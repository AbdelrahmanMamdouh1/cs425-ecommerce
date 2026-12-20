/*
 * npm run sign-webhook -- [options]
 * Prints a ready-to-paste, correctly signed webhook request for order-service's requests.http.
 * Used to test: duplicates (send the same output twice), bad signatures (--bad), old timestamps (--old).
 *
 * Options:
 *   --event payment.succeeded|payment.failed   (default payment.succeeded)
 *   --order <orderId>                           (default 6660aa11bb22cc33dd44ee55)
 *   --payment <paymentId>                       (default 6665f6a7b8c9d0e1f2a3b4c5)
 *   --amount <number>                           (default 619.98)
 *   --event-id <uuid>                           (default: a new random UUID)
 *   --old                                       timestamp 10 minutes in the past (-> 401)
 *   --bad                                       wrong signature (-> 401)
 * The secret is PAYMENT_WEBHOOK_SECRET from the environment or from this service's .env file.
 */
import { randomUUID } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { signWebhook } from '../src/webhooks/webhook-signer';

function readEnvFile(): Record<string, string> {
  const path = join(__dirname, '..', '.env');
  if (!existsSync(path)) return {};
  const env: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return env;
}

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const env = { ...readEnvFile(), ...process.env };
const secret = env.PAYMENT_WEBHOOK_SECRET;
if (!secret) {
  console.error('PAYMENT_WEBHOOK_SECRET is not set (put it in services/payment-service/.env)');
  process.exit(1);
}

const event = arg('event') ?? 'payment.succeeded';
const succeeded = event === 'payment.succeeded';
const eventId = arg('event-id') ?? randomUUID();
const payload = {
  id: eventId,
  type: event,
  createdAt: new Date().toISOString(),
  data: {
    paymentId: arg('payment') ?? '6665f6a7b8c9d0e1f2a3b4c5',
    orderId: arg('order') ?? '6660aa11bb22cc33dd44ee55',
    amount: Number(arg('amount') ?? 619.98),
    currency: 'EGP',
    status: succeeded ? 'SUCCEEDED' : 'FAILED',
    ...(succeeded ? {} : { failureReason: 'Card declined (simulated)' }),
  },
};

const body = JSON.stringify(payload);
const timestamp = Math.floor(Date.now() / 1000) - (flag('old') ? 600 : 0);
const signature = flag('bad') ? 'sha256=' + '0'.repeat(64) : signWebhook(secret, timestamp, body);

const label = flag('bad') ? 'expect 401 — bad signature' : flag('old') ? 'expect 401 — old timestamp' : `signed ${event}`;
console.log(`### ${label} (event ${eventId}) — send twice to test duplicates
POST {{baseUrl}}/webhooks/payments
Content-Type: application/json
X-Webhook-Id: ${eventId}
X-Webhook-Event: ${event}
X-Webhook-Timestamp: ${timestamp}
X-Webhook-Signature: ${signature}

${body}
`);
