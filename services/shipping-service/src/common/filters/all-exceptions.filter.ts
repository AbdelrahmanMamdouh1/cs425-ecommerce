// BASE FILE — do not modify.
// Converts every error into the team's standard JSON:
// {"statusCode":404,"error":"Not Found","message":"Product not found","path":"/products/x","timestamp":"..."}
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { STATUS_CODES } from 'http';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    // WebSocket errors (Socket.IO) are sent to the client as an 'exception' event.
    if (host.getType() === 'ws') {
      const client = host.switchToWs().getClient<{ emit: (event: string, data: unknown) => void }>();
      const message =
        exception instanceof Error ? exception.message : 'Internal server error';
      client.emit('exception', { status: 'error', message });
      return;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: unknown = 'Internal server error';
    let extra: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const { message: m, error: _e, statusCode: _s, ...rest } = body as Record<string, unknown>;
        message = m ?? exception.message;
        extra = rest; // e.g. { productId } from a ConflictException({ message, productId })
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    if (response.headersSent) return;
    response.status(statusCode).json({
      statusCode,
      error: STATUS_CODES[statusCode] ?? 'Error',
      message,
      ...extra,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
