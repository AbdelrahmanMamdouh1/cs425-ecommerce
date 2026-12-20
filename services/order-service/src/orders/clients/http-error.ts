import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AxiosError } from 'axios';

// Shared by the 4 clients: turns an axios error from a teammate service into a Nest exception.
// - provider answered 4xx -> the matching Nest exception with the provider's message (and extra fields, e.g. productId)
// - timeout, network error, 5xx -> 502 "<Service> service unavailable"
export function mapProviderError(error: unknown, serviceName: string): HttpException {
  const axiosError = error as AxiosError<Record<string, unknown>>;
  const status = axiosError?.response?.status;
  if (!status || status >= 500) {
    return new BadGatewayException(`${serviceName} service unavailable`);
  }
  const data = axiosError.response?.data ?? {};
  const { statusCode: _s, error: _e, path: _p, timestamp: _t, ...body } = data;
  const payload = { ...body, message: body.message ?? `${serviceName} service error` };
  switch (status) {
    case 400:
      return new BadRequestException(payload);
    case 401:
      // Our internal key was refused: a configuration problem on our side, not the user's fault.
      return new BadGatewayException(`${serviceName} service rejected the internal API key`);
    case 403:
      return new ForbiddenException(payload);
    case 404:
      return new NotFoundException(payload);
    case 409:
      return new ConflictException(payload);
    default:
      return new HttpException(payload, status);
  }
}
