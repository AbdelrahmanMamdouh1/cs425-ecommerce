import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

// CUSTOM INTERCEPTOR: logs every request handled by the controller:
// "POST /payments/665.../confirm 200 12ms user=665..."
// It never logs headers or bodies, so tokens and secrets are never written to the logs.
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest();
    const started = Date.now();
    const line = () => `${request.method} ${request.originalUrl ?? request.url}`;
    const user = () => (request.user?.sub ? ` user=${request.user.sub}` : '');

    return next.handle().pipe(
      tap({
        next: () => {
          const status = http.getResponse().statusCode;
          this.logger.log(`${line()} ${status} ${Date.now() - started}ms${user()}`);
        },
        error: (error: { status?: number; message?: string }) => {
          this.logger.warn(`${line()} ${error?.status ?? 500} ${Date.now() - started}ms${user()} — ${error?.message}`);
        },
      }),
    );
  }
}
