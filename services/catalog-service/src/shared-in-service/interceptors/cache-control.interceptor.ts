// CUSTOM INTERCEPTOR — runs around the handler. After a successful GET it adds
// "Cache-Control: public, max-age=30" so browsers/proxies may reuse public catalog data for 30 seconds.
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

@Injectable()
export class CacheControlInterceptor implements NestInterceptor {
  constructor() {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    return next.handle().pipe(
      tap(() => {
        // Skip when the handler already chose a policy (e.g. the admin list sets "no-store").
        if (request.method === 'GET' && !response.headersSent && !response.getHeader('Cache-Control')) {
          response.setHeader('Cache-Control', 'public, max-age=30');
        }
      }),
    );
  }
}
