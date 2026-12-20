import { CallHandler, ExecutionContext, HttpException, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, finalize, tap } from 'rxjs';

// Nest stores this metadata on handlers decorated with @Sse().
const SSE_METADATA = '__sse__';

// CUSTOM INTERCEPTOR: runs code before AND after the handler.
// Logs every request as "GET /reviews/product/665e... -> 200 in 4ms" (errors with their status).
// For the SSE stream (one long response with many events) it logs once when the stream opens
// and once when the browser disconnects, instead of once per event.
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    const label = `${request.method} ${request.originalUrl ?? request.url}`;
    const started = Date.now(); // before the handler

    if (Reflect.getMetadata(SSE_METADATA, context.getHandler())) {
      this.logger.log(`${label} -> SSE stream opened`);
      return next.handle().pipe(
        finalize(() => this.logger.log(`${label} -> SSE stream closed after ${Date.now() - started}ms`)),
      );
    }

    return next.handle().pipe(
      tap({
        // after the handler succeeded
        next: () => this.logger.log(`${label} -> ${response.statusCode} in ${Date.now() - started}ms`),
        // after the handler threw
        error: (err: unknown) => {
          const status = err instanceof HttpException ? err.getStatus() : 500;
          this.logger.warn(`${label} -> ${status} in ${Date.now() - started}ms`);
        },
      }),
    );
  }
}
