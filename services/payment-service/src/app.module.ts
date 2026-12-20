import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { validateEnv } from './config/env.validation';
import { idPlugin } from './common/database/id-plugin';
import { HealthModule } from './health/health.module';
import { PaymentsModule } from './payments/payments.module';
import { WebhooksModule } from './webhooks/webhooks.module';

@Module({
  imports: [
    // Reads .env and checks the required variables (see config/env.validation.ts).
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),

    // This service's OWN database (the database name is the last part of MONGODB_URI).
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGODB_URI'),
        connectionFactory: (connection: Connection) => {
          connection.plugin(idPlugin); // every document is returned with "id" instead of "_id"
          return connection;
        },
      }),
    }),

    // JwtService is available everywhere (used by JwtAuthGuard and by your own guards).
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),

    HealthModule,

    // ── STUDENT: import your feature modules below (this is the only change allowed in this file) ──
    WebhooksModule, // first, so payments/webhooks/... routes are matched before payments/:id
    PaymentsModule,
  ],
})
export class AppModule {}
