import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller';
import { ROUTES } from './routes';

function validateEnv(config: Record<string, unknown>) {
  const missing = ['CORS_ORIGIN', ...ROUTES.map((r) => r.envVar)].filter((k) => !config[k]);
  if (missing.length) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}. Copy .env.example to .env.`);
  }
  return config;
}

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })],
  controllers: [HealthController],
})
export class AppModule {}
