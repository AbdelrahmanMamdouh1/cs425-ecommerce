import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

// CUSTOM INTERCEPTOR: measures how long the handler took and adds the response header
// "X-Response-Time: 12ms" — on success AND on errors (the exception filter writes the body afterwards).
@Injectable()
export class TimingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context.switchToHttp().getResponse();
    const started = Date.now(); // before the handler

    const setHeader = () => {
      if (!response.headersSent) response.setHeader('X-Response-Time', `${Date.now() - started}ms`);
    };

    // after the handler: the body is not written yet, so the header can still be added
    return next.handle().pipe(tap({ next: setHeader, error: setHeader }));
  }
}
