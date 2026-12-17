// BASE FILE — do not modify (ask Abdelrahman if you think it must change).
import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

export const SERVICE_NAME = 'notification-service';

async function bootstrap() {
  // rawBody: true keeps the exact request bytes in req.rawBody (needed to verify webhook signatures).
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Validates every DTO: unknown fields are rejected, strings like "5" are converted to numbers.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  // Turns every error into the team's standard error JSON.
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 4051);
  await app.listen(port, '0.0.0.0');
  Logger.log(`${SERVICE_NAME} listening on http://localhost:${port}`, 'Bootstrap');
}
void bootstrap();
