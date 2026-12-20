// The teammate clients: correct URL/header/body, and the right error mapping.
import { HttpService } from '@nestjs/axios';
import { BadGatewayException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { NotificationClient } from '../src/shipments/clients/notification.client';
import { OrderClient } from '../src/shipments/clients/order.client';

const config = {
  getOrThrow: (key: string) =>
    ({ ORDER_SERVICE_URL: 'http://order', NOTIFICATION_SERVICE_URL: 'http://notify', INTERNAL_API_KEY: 'k' })[key],
} as unknown as ConfigService;

const httpError = (status?: number) =>
  throwError(() => Object.assign(new Error('fail'), status ? { response: { status, data: { message: `HTTP ${status}` } } } : {}));

describe('OrderClient (C9)', () => {
  it('PATCHes /internal/orders/:id/status with the internal key', async () => {
    const http = { patch: jest.fn().mockReturnValue(of({ data: { id: 'o1', status: 'SHIPPED' } })) };
    await new OrderClient(http as unknown as HttpService, config).updateStatus('o1', 'SHIPPED', 's1');
    expect(http.patch).toHaveBeenCalledWith(
      'http://order/internal/orders/o1/status',
      { status: 'SHIPPED', shipmentId: 's1' },
      { headers: { 'x-internal-api-key': 'k' } },
    );
  });

  it.each([
    [undefined, BadGatewayException], // timeout / network error
    [503, BadGatewayException],
    [404, NotFoundException],
    [409, ConflictException],
  ])('error %p → %p', async (status, exception) => {
    const http = { patch: jest.fn().mockReturnValue(httpError(status)) };
    await expect(new OrderClient(http as unknown as HttpService, config).updateStatus('o1', 'DELIVERED', 's1')).rejects.toBeInstanceOf(
      exception,
    );
  });
});

describe('NotificationClient (C12)', () => {
  const input = { audience: 'user' as const, userId: 'u1', type: 'SHIPMENT_UPDATED' as const, title: 'Shipment update', message: 'm' };

  it('POSTs /internal/notifications', async () => {
    const http = { post: jest.fn().mockReturnValue(of({ data: { id: 'n1' } })) };
    await new NotificationClient(http as unknown as HttpService, config).notify(input);
    expect(http.post).toHaveBeenCalledWith('http://notify/internal/notifications', input, { headers: { 'x-internal-api-key': 'k' } });
  });

  it('never throws (fire-and-forget)', async () => {
    const http = { post: jest.fn().mockReturnValue(httpError(503)) };
    await expect(new NotificationClient(http as unknown as HttpService, config).notify(input)).resolves.toBeUndefined();
  });
});
