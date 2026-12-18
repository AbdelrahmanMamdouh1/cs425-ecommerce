import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

// CUSTOM INTERCEPTOR — logs one line per REST request: method, url, status code, duration.
// Example: "GET /chat/conversations 200 14ms". Never logs bodies or tokens.
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const start = Date.now();
    const request = context.switchToHttp().getRequest();
    const line = () => `${request.method} ${request.url}`;

    return next.handle().pipe(
      tap({
        next: () => {
          const status = context.switchToHttp().getResponse().statusCode;
          this.logger.log(`${line()} ${status} ${Date.now() - start}ms`);
        },
        error: (err: { status?: number }) => {
          this.logger.warn(`${line()} ${err?.status ?? 500} ${Date.now() - start}ms`);
        },
      }),
    );
  }
}
