// CUSTOM INTERCEPTOR — logs every request: "GET /inventory/x/changes → 200 in 25003ms".
// Useful to SEE long polling: each changes request stays open until stock changes or 25 s pass.
import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const started = Date.now();
    const label = `${request.method} ${request.originalUrl ?? request.url}`;
    return next.handle().pipe(
      tap({
        next: () => this.logger.log(`${label} → ${response.statusCode} in ${Date.now() - started}ms`),
        error: (err) => this.logger.warn(`${label} → ${err?.status ?? 500} in ${Date.now() - started}ms`),
      }),
    );
  }
}
