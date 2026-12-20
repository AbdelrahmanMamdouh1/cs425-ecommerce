import { CallHandler, ExecutionContext, HttpException, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

// CUSTOM INTERCEPTOR: runs code before AND after the handler.
// Logs every request as "GET /notifications/unread-count -> 200 in 4ms" (and errors with their status).
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    const started = Date.now(); // before the handler

    return next.handle().pipe(
      tap({
        // after the handler succeeded
        next: () => {
          this.logger.log(`${request.method} ${request.originalUrl ?? request.url} -> ${response.statusCode} in ${Date.now() - started}ms`);
        },
        // after the handler threw
        error: (err: unknown) => {
          const status = err instanceof HttpException ? err.getStatus() : 500;
          this.logger.warn(`${request.method} ${request.originalUrl ?? request.url} -> ${status} in ${Date.now() - started}ms`);
        },
      }),
    );
  }
}
