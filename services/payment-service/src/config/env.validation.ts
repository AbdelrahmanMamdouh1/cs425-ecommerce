// You MAY add your own variable names to REQUIRED or OPTIONAL_DEFAULTS.
const REQUIRED = ['MONGODB_URI', 'JWT_SECRET', 'INTERNAL_API_KEY', 'ORDER_SERVICE_URL', 'ORDER_WEBHOOK_URL', 'PAYMENT_WEBHOOK_SECRET'];

const OPTIONAL_DEFAULTS: Record<string, string> = {
  NODE_ENV: 'development',
  PORT: '4021',
  WEBHOOK_MAX_ATTEMPTS: '4',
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
