// You MAY add your own variable names to REQUIRED or OPTIONAL_DEFAULTS.
const REQUIRED = ['MONGODB_URI', 'JWT_SECRET', 'INTERNAL_API_KEY', 'CART_SERVICE_URL', 'INVENTORY_SERVICE_URL', 'SHIPPING_SERVICE_URL', 'NOTIFICATION_SERVICE_URL', 'PAYMENT_WEBHOOK_SECRET'];

const OPTIONAL_DEFAULTS: Record<string, string> = {
  NODE_ENV: 'development',
  PORT: '4020',
};

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const missing = REQUIRED.filter((key) => !config[key] || String(config[key]).trim() === '');
  if (missing.length > 0) {
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill them in.`,
    );
  }
  return { ...OPTIONAL_DEFAULTS, ...config };
}
