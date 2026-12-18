import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

// CUSTOM INTERCEPTOR — measures how long each request takes and returns it
// in the "X-Response-Time" header (e.g. "X-Response-Time: 12ms").
@Injectable()
export class TimingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Timing');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const start = Date.now();
    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();

    return next.handle().pipe(
      // tap runs when the handler has produced its result, before the body is sent.
      tap(() => {
        const ms = Date.now() - start;
        if (!response.headersSent) response.setHeader('X-Response-Time', `${ms}ms`);
        this.logger.debug(`${request.method} ${request.url} ${ms}ms`);
      }),
    );
  }
}
